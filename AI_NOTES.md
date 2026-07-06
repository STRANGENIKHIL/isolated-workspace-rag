# AI Notes - Collaboration & Architectural Decisions

This document reflects the collaboration process between the user and Antigravity (AI assistant) in designing and implementing the isolated multi-workspace RAG application.

---

## 1. AI Tools & Work Split
*   **AI Assistant**: Antigravity (powered by Gemini 3.5 Flash) was utilized for generating initial boilerplate schemas, writing database connection wrappers, implementing chunking helpers, writing the css design tokens inspired by ElevenLabs, and mapping the Gemini tool execution turn patterns.
*   **Developer/User**: Defined the strict pgvector database isolation constraint, selected Neon Database as the serverless host, requested the latest Next.js 15+ App Router, integrated the ElevenLabs design spec, and initiated CLI commands.

---

## 2. Key Architectural Decisions

### A. Vector Isolation (pgvector in SQL vs Application-level Filtering)
We chose to enforce tenant isolation by embedding the `workspace_id` constraint directly within the SQL query itself:
```sql
SELECT ... WHERE workspace_id = $1 ORDER BY embedding <=> $2 LIMIT 5;
```
Enforcing isolation during the database retrieve stage (rather than fetching top-K and filtering out other workspaces in JavaScript) ensures:
1.  **Security**: Zero risk of information leakage because chunks from other workspaces are never loaded in memory.
2.  **Performance**: Avoids the "recall collapse" bug where all top-5 chunks matched could belong to Workspace B, which would leave 0 valid context chunks for Workspace A after post-retrieval filtering.

### B. Inline Multi-turn Tool Calling Loop
Instead of making client-side round-trips for tool execution (which slows down interactions and complicates client state), we implemented a server-side while-loop inside the API endpoint `/api/chat/route.ts`:
```typescript
while (response.functionCalls && response.functionCalls.length > 0) {
  // Execute local tool execution turn...
  response = await chat.sendMessage({ message: functionResponses });
}
```
This isolates the agent state machine strictly to the serverless container execution context, resulting in faster tokens delivery and cleaner client code.

### C. Embedding Model Fallback Chain
To avoid API route failures due to regional model lockouts or deprecations (such as regional API access limitations on `text-embedding-004`), we designed a fallback chain:
`text-embedding-004` ➔ `gemini-embedding-001` (with Matryoshka Representation Learning set to 768 dimensions) ➔ `gemini-embedding-2` (truncated to 768 dimensions).
This ensures high availability across any user key region without violating database vector dimension bounds.

### D. Single-Roundtrip Schema Bootstrapping
PostgreSQL connections on serverless Neon instances can add latency. Sequential checks for 7 `CREATE TABLE` and extension operations during route compiler boots added up to 400ms of lag. We optimized this by batching all table creations into a single raw SQL block (1 network roundtrip instead of 7) and cache the initialization promise on `globalThis` to bypass check steps on hot-reloads.

---

## 3. Hardest Bugs & Resolutions

### The Windows PowerShell UTF-16LE Encoding Gotcha
*   **The Issue**: Running PowerShell command redirects (`>`) created files encoded in **UTF-16LE** (the default redirection encoding on Windows).
*   **Symptoms**: Python JSON parsers and file viewers crashed with encoding exceptions.
*   **The Resolution**: Abandoned shell redirects and wrote JSON structures directly in python using `Path.write_text(..., encoding='utf-8')` to enforce cross-platform compatibility.

### The Sidebar Flexbox & Responsive Squishing Bug
*   **The Issue**: Sidebar components mapped horizontally in a single squished line, causing overlapping text and blocking the dropdown arrows.
*   **The Resolution**: Fixed a syntax typo in the sidebar layout (`flex-direction: col;` instead of `flex-direction: column;` which defaulted the container layout to `row`). We also added mobile media queries (`@media (max-width: 1024px)`) to automatically collapse the layout columns into a single vertical scrollable stack on mobile viewports.

---

## 4. Future Improvements (With More Time)
1.  **Hybrid Text + Vector Search**: Combine BM25 keyword matching with pgvector cosine similarity to capture exact names/IDs and semantic meanings simultaneously.
2.  **Streaming Text Delivery**: Stream responses chunk-by-chunk using Server-Sent Events (SSE) or readable streams in Next.js.
3.  **Third-Party Webhook Registrations**: Allow users to enter actual Slack/Discord webhook URLs directly into the workspace setting pane, replacing the simulated webhook dispatch.

