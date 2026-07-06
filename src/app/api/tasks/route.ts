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

export async function PATCH(req: Request) {
  await ensureDb();
  
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { taskId, status, workspaceId } = body;

    if (!taskId || !status || !workspaceId) {
      return NextResponse.json({ error: 'Missing required parameters: taskId, status, workspaceId' }, { status: 400 });
    }

    // 1. Verify workspace ownership
    const workspaceCheck = await sql`
      SELECT id FROM workspaces 
      WHERE id = ${workspaceId} AND user_id = ${userId}
      LIMIT 1
    `;

    if (workspaceCheck.length === 0) {
      return NextResponse.json({ error: 'Forbidden: Workspace access denied' }, { status: 403 });
    }

    // 2. Perform task update
    const result = await sql`
      UPDATE tasks 
      SET status = ${status}
      WHERE id = ${taskId} AND workspace_id = ${workspaceId}
      RETURNING id, title, description, status, created_at as "createdAt"
    `;

    if (result.length === 0) {
      return NextResponse.json({ error: 'Task not found in this workspace' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      task: result[0]
    });
  } catch (err) {
    console.error('Update task error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
