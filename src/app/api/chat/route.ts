import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { sql, ensureDb } from '@/lib/db';
import { runAgent } from '@/lib/agent';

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

export async function POST(req: Request) {
  await ensureDb();
  
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { workspaceId, message, history = [] } = body;

    if (!workspaceId || !message) {
      return NextResponse.json({ error: 'Missing workspaceId or message' }, { status: 400 });
    }

    // 1. Verify workspace ownership
    const workspaceCheck = await sql`
      SELECT id FROM workspaces 
      WHERE id = ${workspaceId} AND user_id = ${userId}
      LIMIT 1
    `;

    if (workspaceCheck.length === 0) {
      return NextResponse.json({ error: 'Forbidden: Workspace not found or unauthorized' }, { status: 403 });
    }

    // 2. Execute RAG agent loop
    const result = await runAgent(workspaceId, message, history);

    return NextResponse.json(result);
  } catch (err) {
    console.error('Chat API Error:', err);
    return NextResponse.json({ 
      error: `Failed to process assistant prompt: ${(err as Error).message}` 
    }, { status: 500 });
  }
}
