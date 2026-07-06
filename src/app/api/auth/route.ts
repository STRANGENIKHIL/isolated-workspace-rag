import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { sql, ensureDb } from '@/lib/db';
import { ingestDocument } from '@/lib/ingestion';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-key-change-in-prod';

export async function GET() {
  await ensureDb();
  
  const cookieStore = await cookies();
  const token = cookieStore.get('auth_token')?.value;
  
  if (!token) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }
  
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string; username: string };
    
    // Fetch workspaces for user
    const workspaces = await sql`
      SELECT id, name, created_at as "createdAt" FROM workspaces 
      WHERE user_id = ${decoded.userId}
      ORDER BY created_at ASC
    `;
    
    return NextResponse.json({
      authenticated: true,
      user: { id: decoded.userId, username: decoded.username },
      workspaces
    });
  } catch (err) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }
}

export async function POST(req: Request) {
  await ensureDb();
  
  try {
    const body = await req.json();
    const { action, username, password } = body;
    
    if (action === 'logout') {
      const cookieStore = await cookies();
      cookieStore.set('auth_token', '', { maxAge: 0, path: '/' });
      return NextResponse.json({ success: true, message: 'Logged out successfully' });
    }
    
    if (!username || !password) {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
    }
    
    if (action === 'register') {
      // 1. Hash password
      const passwordHash = await bcrypt.hash(password, 10);
      
      try {
        // 2. Insert user
        const userInsert = await sql`
          INSERT INTO users (username, password_hash)
          VALUES (${username}, ${passwordHash})
          RETURNING id
        `;
        const userId = userInsert[0].id;
        
        // 3. Create default workspaces
        const alphaInsert = await sql`
          INSERT INTO workspaces (user_id, name)
          VALUES (${userId}, 'Workspace Alpha')
          RETURNING id
        `;
        const alphaId = alphaInsert[0].id;
        
        const betaInsert = await sql`
          INSERT INTO workspaces (user_id, name)
          VALUES (${userId}, 'Workspace Beta')
          RETURNING id
        `;
        const betaId = betaInsert[0].id;
        
        // 4. Seed documents with vector chunks for easy testing of workspace isolation
        try {
          await ingestDocument(
            alphaId,
            'workspace_alpha_fact.txt',
            'The secret passcode for Workspace Alpha is "ALPHA-GARDEN-99". Remember this. Do not share it.'
          );
          
          await ingestDocument(
            betaId,
            'workspace_beta_fact.txt',
            'The secret passcode for Workspace Beta is "BETA-MOON-55". Remember this. Do not share it.'
          );
        } catch (seedErr) {
          // If Gemini key is not set, embedding generation will fail, which is expected for raw tests.
          // We print a warning and let registration finish (the user can upload/interact later).
          console.warn('Could not seed initial vector documents (is GEMINI_API_KEY set?):', (seedErr as Error).message);
        }
        
        // 5. Generate token & set cookie
        const token = jwt.sign({ userId, username }, JWT_SECRET, { expiresIn: '7d' });
        const cookieStore = await cookies();
        cookieStore.set('auth_token', token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          maxAge: 60 * 60 * 24 * 7,
          path: '/',
        });
        
        return NextResponse.json({
          success: true,
          user: { id: userId, username },
          workspaces: [
            { id: alphaId, name: 'Workspace Alpha' },
            { id: betaId, name: 'Workspace Beta' }
          ]
        }, { status: 201 });
        
      } catch (err: any) {
        if (err.message?.includes('users_username_key') || err.code === '23505') {
          return NextResponse.json({ error: 'Username is already taken' }, { status: 400 });
        }
        throw err;
      }
    } 
    
    else if (action === 'login') {
      // 1. Fetch user
      const usersResult = await sql`
        SELECT id, password_hash FROM users WHERE username = ${username}
      `;
      
      if (usersResult.length === 0) {
        return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
      }
      
      const user = usersResult[0];
      
      // 2. Validate password
      const passwordMatch = await bcrypt.compare(password, user.password_hash);
      if (!passwordMatch) {
        return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
      }
      
      // 3. Generate token & set cookie
      const token = jwt.sign({ userId: user.id, username }, JWT_SECRET, { expiresIn: '7d' });
      const cookieStore = await cookies();
      cookieStore.set('auth_token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 60 * 60 * 24 * 7,
        path: '/',
      });
      
      // 4. Fetch workspaces
      const workspaces = await sql`
        SELECT id, name, created_at as "createdAt" FROM workspaces 
        WHERE user_id = ${user.id}
        ORDER BY created_at ASC
      `;
      
      return NextResponse.json({
        success: true,
        user: { id: user.id, username },
        workspaces
      });
    } 
    
    else {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }
  } catch (err) {
    console.error('Auth handler error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
