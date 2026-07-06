import crypto from 'crypto';
import { sql } from './db';
import { getEmbedding } from './gemini';

/**
 * Splits text into chunks with a specified size and overlap.
 * Tries to split on word/line boundaries where possible.
 */
export function chunkText(text: string, chunkSize: number = 1000, overlap: number = 200): string[] {
  const chunks: string[] = [];
  let start = 0;
  
  if (text.length <= chunkSize) {
    return [text.trim()];
  }
  
  while (start < text.length) {
    let end = start + chunkSize;
    if (end >= text.length) {
      chunks.push(text.slice(start).trim());
      break;
    }
    
    // Attempt to locate a word or line boundary to avoid middle-word splits
    const segment = text.slice(start, end);
    const lastSpace = segment.lastIndexOf(' ');
    const lastNewline = segment.lastIndexOf('\n');
    const splitPoint = Math.max(lastSpace, lastNewline);
    
    if (splitPoint > chunkSize * 0.5) {
      // Split at the boundary relative to the overall string
      end = start + splitPoint + 1;
    }
    
    chunks.push(text.slice(start, end).trim());
    start = end - overlap;
    
    // Safety break to prevent infinite loops
    if (overlap >= chunkSize || start < 0) {
      start = end;
    }
  }
  
  return chunks.filter(c => c.length > 0);
}

/**
 * Computes SHA-256 hash of a string.
 */
export function computeHash(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

interface IngestionResult {
  documentId: string;
  status: 'created' | 'skipped' | 'updated';
  chunksCount: number;
}

/**
 * Ingests a document: hashes, chunk splits, embeds, and saves to database.
 * Supports strict idempotency.
 */
export async function ingestDocument(
  workspaceId: string,
  name: string,
  content: string
): Promise<IngestionResult> {
  const hash = computeHash(content);
  
  // 1. Check if same document content exists in this workspace (idempotency)
  const existingByHash = await sql`
    SELECT id FROM documents 
    WHERE workspace_id = ${workspaceId} AND hash = ${hash}
    LIMIT 1
  `;
  
  if (existingByHash.length > 0) {
    const docId = existingByHash[0].id;
    // Count existing chunks to return
    const chunkCountResult = await sql`
      SELECT COUNT(*) as count FROM chunks WHERE document_id = ${docId}
    `;
    return {
      documentId: docId,
      status: 'skipped',
      chunksCount: parseInt(chunkCountResult[0].count, 10),
    };
  }
  
  // 2. Check if a document with same name exists (update scenario)
  const existingByName = await sql`
    SELECT id FROM documents 
    WHERE workspace_id = ${workspaceId} AND name = ${name}
    LIMIT 1
  `;
  
  let documentId: string;
  let status: 'created' | 'updated' = 'created';
  
  if (existingByName.length > 0) {
    documentId = existingByName[0].id;
    status = 'updated';
    
    // Delete existing document chunks (cascading deletes will clear the database)
    await sql`
      DELETE FROM documents WHERE id = ${documentId}
    `;
  }
  
  // 3. Create document record
  const docInsertResult = await sql`
    INSERT INTO documents (workspace_id, name, content, hash)
    VALUES (${workspaceId}, ${name}, ${content}, ${hash})
    RETURNING id
  `;
  documentId = docInsertResult[0].id;
  
  // 4. Split document into chunks
  const textChunks = chunkText(content);
  
  // 5. Generate embeddings and insert chunks
  let chunksCount = 0;
  for (const chunk of textChunks) {
    try {
      const embedding = await getEmbedding(chunk);
      const embeddingVectorString = `[${embedding.join(',')}]`;
      
      await sql`
        INSERT INTO chunks (workspace_id, document_id, content, embedding)
        VALUES (${workspaceId}, ${documentId}, ${chunk}, ${embeddingVectorString}::vector)
      `;
      chunksCount++;
    } catch (err) {
      console.error(`Failed to ingest chunk ${chunksCount} for document "${name}":`, err);
      // Clean up ingested document so we don't leave partial states
      await sql`DELETE FROM documents WHERE id = ${documentId}`;
      throw new Error(`Ingestion failed at chunk ${chunksCount}: ${(err as Error).message}`);
    }
  }
  
  return {
    documentId,
    status,
    chunksCount,
  };
}
