import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { sql, ensureDb } from '@/lib/db';
import { ingestDocument } from '@/lib/ingestion';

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

// GET: Lists all uploaded documents inside the active workspace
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

    // 2. Fetch documents
    const documents = await sql`
      SELECT id, name, LENGTH(content) as size, created_at as "createdAt"
      FROM documents
      WHERE workspace_id = ${workspaceId}
      ORDER BY created_at DESC
    `;

    return NextResponse.json(documents);
  } catch (err) {
    console.error('List documents error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST: Handles document upload and vector ingestion
export async function POST(req: Request) {
  await ensureDb();
  
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const workspaceId = formData.get('workspaceId') as string | null;

    if (!file || !workspaceId) {
      return NextResponse.json({ error: 'Missing file or workspaceId' }, { status: 400 });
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

    // 2. Read file text contents
    const content = await file.text();
    const name = file.name;

    if (!content.trim()) {
      return NextResponse.json({ error: 'File content cannot be empty' }, { status: 400 });
    }

    // 3. Run the ingestion process (chunking, embedding, indexing)
    const result = await ingestDocument(workspaceId, name, content);

    return NextResponse.json({
      success: true,
      documentId: result.documentId,
      status: result.status,
      chunksCount: result.chunksCount,
      message: result.status === 'skipped' 
        ? `Document "${name}" already exists and is fully indexed (idempotent skip).` 
        : `Successfully ingested document "${name}" into ${result.chunksCount} chunks.`
    });

  } catch (err) {
    console.error('Document ingestion error:', err);
    return NextResponse.json({ 
      error: `Failed to process document: ${(err as Error).message}` 
    }, { status: 500 });
  }
}

// DELETE: Deletes an uploaded document and cascades to clean up its vector chunks
export async function DELETE(req: Request) {
  await ensureDb();
  
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const documentId = searchParams.get('documentId');
    const workspaceId = searchParams.get('workspaceId');

    if (!documentId || !workspaceId) {
      return NextResponse.json({ error: 'Missing documentId or workspaceId' }, { status: 400 });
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

    // 2. Delete document (cascading deletes will clear related chunks from chunks table)
    const deleteResult = await sql`
      DELETE FROM documents 
      WHERE id = ${documentId} AND workspace_id = ${workspaceId}
      RETURNING id, name
    `;

    if (deleteResult.length === 0) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: `Successfully deleted document "${deleteResult[0].name}" and all related vector chunks.`
    });

  } catch (err) {
    console.error('Delete document error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

