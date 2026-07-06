# Isolated Multi-Workspace RAG App with AI Assistant & Tool Calling

A full-stack, secure, multi-tenant/workspace Retrieval-Augmented Generation (RAG) dashboard application built with **Next.js 15+ (App Router)** and **PostgreSQL (Neon)** using the **pgvector** extension. 

The application is styled following the editorial, premium **ElevenLabs** brand guidelines (off-white canvas, warm ink, Waldenburg serif-based display headers, and drifting background gradient orbs).

---

## Core Features
1. **Sandboxed Login & Multi-Workspace**: Users sign in and create/switch between distinct workspaces. All chat queries, document management, and side effects are locked to the active workspace.
2. **Strict Vector isolation**: A single database table (`chunks`) holds all vectors. Retrieval applies the `workspace_id` constraint *directly in the pgvector SQL search*, preventing any possible cross-workspace data leakage.
3. **Idempotent Ingestion**: Documents are hashed using SHA-256 before ingestion. Re-uploading a document with matching content in the same workspace skips processing to prevent chunk duplication.
4. **Interactive Grounded Citations**: The model cites its sources inline using file badges (e.g. `[source.txt]`). Clicking a badge scrolls to and highlights the source chunk. If a workspace does not contain the answer, the agent states *"I do not have enough information in this workspace to answer your question"* instead of hallucinating.
5. **Workspace Tool Side Effects**: The assistant has access to schema-validated tools:
   - `save_task`: Mutates the PostgreSQL `tasks` database table (renders in the active Workspace Tasks panel).
   - `send_notification`: Logs alerts and triggers mock external webhooks (renders in the live Tool Audit Log timeline).
6. **Programmatic Verification**: Includes a CLI test suite to verify tenant isolation boundaries and RAG answer correctness.

---

## Database Architecture
The PostgreSQL database (Neon) includes the following tables:
*   `users`: ID, unique username, and encrypted passwords.
*   `workspaces`: Workspace IDs linked to the owner.
*   `documents`: Files linked to the workspace, storing content and SHA-256 hashes.
*   `chunks`: Chunks containing raw content and **768-dimensional** vector embeddings (`text-embedding-004`).
*   `tasks`: Task board tracking elements created by the agent.
*   `tool_calls`: Log of execution states (arguments, duration, outcomes) for audit.

---

## Local Setup

### 1. Prerequisites
*   Node.js v20.x or higher
*   A free [Neon Database](https://neon.tech) account (PostgreSQL with `pgvector` support, no credit card required)
*   A free Google Gemini API Key from [Google AI Studio](https://aistudio.google.com)

### 2. Installation
Clone the repository and install npm packages:
```bash
npm install
```

### 3. Environment Variables
Create a `.env` file in the root directory by copying the example template:
```bash
cp .env.example .env
```
Fill in your database URL and Gemini key:
*   `DATABASE_URL`: Your Neon Postgres connection string.
*   `GEMINI_API_KEY`: Your Google AI Studio API key.
*   `JWT_SECRET`: Any random string (e.g., `my-super-secret-key-123`).

### 4. Running the App
Start the development server:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser. Tables will be automatically created on startup.

---

## Automated Isolation Testing
To run the automated pgvector security isolation tests, run:
```bash
npx tsx src/scripts/test-isolation.ts
```
The test suite:
1. Creates a temporary test account.
2. Ingests Workspace A with an Alpha passcode fact.
3. Ingests Workspace B with a Beta passcode fact.
4. Queries Workspace B for Workspace A's passcode (Asserts: returns 0 retrieved chunks and refusal answer).
5. Queries Workspace Alpha for its own passcode (Asserts: returns the passcode matching the source document).
6. Clears the test records.

---

## Deployment
This app can be deployed for free on **Vercel** or **Render**:
1. Create a Vercel project linked to your GitHub repository.
2. Add your environment variables (`DATABASE_URL`, `GEMINI_API_KEY`, `JWT_SECRET`) in the project settings.
3. Push to deploy!
