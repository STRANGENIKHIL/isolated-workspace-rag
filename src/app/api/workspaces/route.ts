import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { sql, ensureDb } from '@/lib/db';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-key-change-in-prod';

async function getUserId(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('auth_token')?.value;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string };
    return decoded.userId;
  } catch {
    return null;
  }
}

export async function GET() {
  await ensureDb();
  
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const workspaces = await sql`
      SELECT id, name, created_at as "createdAt" FROM workspaces 
      WHERE user_id = ${userId}
      ORDER BY created_at ASC
    `;
    return NextResponse.json(workspaces);
  } catch (err) {
    console.error('List workspaces error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  await ensureDb();
  
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { name } = await req.json();
    if (!name) {
      return NextResponse.json({ error: 'Workspace name is required' }, { status: 400 });
    }

    const result = await sql`
      INSERT INTO workspaces (user_id, name)
      VALUES (${userId}, ${name})
      RETURNING id, name, created_at as "createdAt"
    `;

    return NextResponse.json(result[0], { status: 201 });
  } catch (err) {
    console.error('Create workspace error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  await ensureDb();
  
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { workspaceId, name } = await req.json();
    if (!workspaceId || !name) {
      return NextResponse.json({ error: 'Workspace ID and new name are required' }, { status: 400 });
    }

    // Update workspace name (must belong to this user)
    const result = await sql`
      UPDATE workspaces 
      SET name = ${name}
      WHERE id = ${workspaceId} AND user_id = ${userId}
      RETURNING id, name, created_at as "createdAt"
    `;

    if (result.length === 0) {
      return NextResponse.json({ error: 'Workspace not found or unauthorized' }, { status: 404 });
    }

    return NextResponse.json(result[0]);
  } catch (err) {
    console.error('Rename workspace error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

