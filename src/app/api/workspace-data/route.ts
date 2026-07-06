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

export async function GET(req: Request) {
  await ensureDb();
  
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const workspaceId = searchParams.get('workspaceId');

    if (!workspaceId) {
      return NextResponse.json({ error: 'Missing workspaceId' }, { status: 400 });
    }

    // 1. Verify workspace ownership
    const workspaceCheck = await sql`
      SELECT id FROM workspaces 
      WHERE id = ${workspaceId} AND user_id = ${userId}
      LIMIT 1
    `;

    if (workspaceCheck.length === 0) {
      return NextResponse.json({ error: 'Forbidden: Workspace not found' }, { status: 403 });
    }

    // 2. Fetch workspace items in parallel
    const [tasks, toolCalls, documents] = await Promise.all([
      sql`
        SELECT id, title, description, status, created_at as "createdAt"
        FROM tasks
        WHERE workspace_id = ${workspaceId}
        ORDER BY created_at DESC
      `,
      sql`
        SELECT id, tool_name as "toolName", arguments, result, status, created_at as "createdAt"
        FROM tool_calls
        WHERE workspace_id = ${workspaceId}
        ORDER BY created_at DESC
      `,
      sql`
        SELECT id, name, LENGTH(content) as size, created_at as "createdAt"
        FROM documents
        WHERE workspace_id = ${workspaceId}
        ORDER BY created_at DESC
      `
    ]);

    return NextResponse.json({
      tasks,
      toolCalls,
      documents
    });

  } catch (err) {
    console.error('Workspace data fetch error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
