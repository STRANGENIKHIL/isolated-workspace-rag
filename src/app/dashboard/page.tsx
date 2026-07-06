'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

interface User {
  id: string;
  username: string;
}

interface Workspace {
  id: string;
  name: string;
}

interface DocumentItem {
  id: string;
  name: string;
  size: number;
  createdAt: string;
}

interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  status: 'pending' | 'in_progress' | 'completed';
  createdAt: string;
}

interface ToolCallLog {
  id: string;
  toolName: string;
  arguments: any;
  result: any;
  status: 'success' | 'failed' | 'running';
  createdAt: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  retrievedChunks?: any[];
  toolCalls?: any[];
}

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [showNewWorkspaceForm, setShowNewWorkspaceForm] = useState(false);

  // Active workspace data
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [toolCalls, setToolCalls] = useState<ToolCallLog[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Chat states
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [lastDebugChunks, setLastDebugChunks] = useState<any[]>([]);
  const [showDebugPanel, setShowDebugPanel] = useState(false);

  // Upload states
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{ success: boolean; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // 1. Initial authentication check & workspaces fetch
  useEffect(() => {
    fetch('/api/auth')
      .then((res) => res.json())
      .then((data) => {
        if (!data.authenticated) {
          router.push('/');
        } else {
          setUser(data.user);
          setWorkspaces(data.workspaces || []);
          if (data.workspaces && data.workspaces.length > 0) {
            setActiveWorkspaceId(data.workspaces[0].id);
          }
        }
      })
      .catch((err) => {
        console.error('Session check failed:', err);
        router.push('/');
      });
  }, [router]);

  // 2. Fetch workspace items (docs, tasks, tool calls) whenever active workspace switches
  useEffect(() => {
    if (!activeWorkspaceId) return;

    setLoadingData(true);
    // Reset chat history and debug panels when changing workspaces to ensure strict cognitive separation
    setMessages([]);
    setLastDebugChunks([]);

    fetch(`/api/workspace-data?workspaceId=${activeWorkspaceId}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch workspace data');
        return res.json();
      })
      .then((data) => {
        setDocuments(data.documents || []);
        setTasks(data.tasks || []);
        setToolCalls(data.toolCalls || []);
      })
      .catch((err) => console.error('Error fetching workspace data:', err))
      .finally(() => setLoadingData(false));
  }, [activeWorkspaceId]);

  // Scroll chat window to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sendingMessage]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' })
      });
      router.push('/');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkspaceName.trim()) return;

    try {
      const res = await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newWorkspaceName.trim() })
      });

      if (!res.ok) throw new Error('Failed to create workspace');
      const newWs = await res.json();
      
      setWorkspaces([...workspaces, newWs]);
      setActiveWorkspaceId(newWs.id);
      setNewWorkspaceName('');
      setShowNewWorkspaceForm(false);
    } catch (err) {
      console.error(err);
    }
  };

  const handleRenameWorkspace = async () => {
    if (!activeWorkspaceId) return;
    const currentName = workspaces.find((w) => w.id === activeWorkspaceId)?.name || '';
    const newName = prompt(`Rename workspace "${currentName}" to:`, currentName);
    
    if (newName === null) return;
    if (!newName.trim()) {
      alert('Workspace name cannot be empty');
      return;
    }

    try {
      const res = await fetch('/api/workspaces', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: activeWorkspaceId,
          name: newName.trim()
        })
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to rename workspace');
      }

      const updatedWs = await res.json();

      setWorkspaces((prev) =>
        prev.map((w) => (w.id === activeWorkspaceId ? { ...w, name: updatedWs.name } : w))
      );
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeWorkspaceId) return;

    setUploading(true);
    setUploadStatus(null);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('workspaceId', activeWorkspaceId);

    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        body: formData
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      setUploadStatus({ success: true, message: data.message });
      
      // Refresh documents list
      const docsRes = await fetch(`/api/documents?workspaceId=${activeWorkspaceId}`);
      if (docsRes.ok) {
        const updatedDocs = await docsRes.json();
        setDocuments(updatedDocs);
      }
    } catch (err: any) {
      setUploadStatus({ success: false, message: err.message });
    } finally {
      setUploading(false);
      // Reset input value to allow re-uploading same file
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteDocument = async (docId: string, docName: string) => {
    if (!activeWorkspaceId) return;
    if (!confirm(`Are you sure you want to delete "${docName}"? This will permanently remove its contents and vector chunks from this workspace.`)) return;

    try {
      const res = await fetch(`/api/documents?documentId=${docId}&workspaceId=${activeWorkspaceId}`, {
        method: 'DELETE'
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete document');
      }

      // Refresh documents list
      setDocuments((prev) => prev.filter((doc) => doc.id !== docId));
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim() || sendingMessage || !activeWorkspaceId) return;

    const userQuery = inputMessage.trim();
    setInputMessage('');
    
    // 1. Add user query to chat UI
    const newUserMsg: ChatMessage = { role: 'user', content: userQuery };
    setMessages((prev) => [...prev, newUserMsg]);
    setSendingMessage(true);

    try {
      // 2. Call chat route with conversation history
      const historyPayload = messages.map((m) => ({
        role: m.role,
        content: m.content
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: activeWorkspaceId,
          message: userQuery,
          history: historyPayload
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send message');

      // 3. Update chat messages state
      const newAssistantMsg: ChatMessage = {
        role: 'assistant',
        content: data.text,
        retrievedChunks: data.retrievedChunks,
        toolCalls: data.toolCalls
      };
      setMessages((prev) => [...prev, newAssistantMsg]);
      
      if (data.retrievedChunks) {
        setLastDebugChunks(data.retrievedChunks);
      }

      // 4. Reactive Refresh: If a tool was executed, reload workspace logs and task listings
      if (data.toolCalls && data.toolCalls.length > 0) {
        const workspaceDataRes = await fetch(`/api/workspace-data?workspaceId=${activeWorkspaceId}`);
        if (workspaceDataRes.ok) {
          const workspaceData = await workspaceDataRes.json();
          setTasks(workspaceData.tasks);
          setToolCalls(workspaceData.toolCalls);
        }
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Error: ${err.message}` }
      ]);
    } finally {
      setSendingMessage(false);
    }
  };

  const handleToggleTaskStatus = async (taskId: string, currentStatus: string) => {
    if (!activeWorkspaceId) return;
    
    const nextStatus = 
      currentStatus === 'pending' ? 'in_progress' : 
      currentStatus === 'in_progress' ? 'completed' : 'pending';

    try {
      const res = await fetch('/api/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskId,
          status: nextStatus,
          workspaceId: activeWorkspaceId
        })
      });

      if (!res.ok) throw new Error('Failed to update task status');
      
      // Update state local list
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t))
      );
    } catch (err) {
      console.error(err);
    }
  };

  // Parses source document brackets e.g. [document_name.txt] into elegant clickable spans
  const parseMessageCitations = (content: string) => {
    const regex = /(\[[a-zA-Z0-9_\-\.\s]+\])/g;
    const parts = content.split(regex);
    
    return parts.map((part, index) => {
      if (part.startsWith('[') && part.endsWith(']')) {
        const docName = part.slice(1, -1);
        return (
          <span
            key={index}
            className="chat-bubble-citation"
            onClick={() => {
              setShowDebugPanel(true);
              // Simple notification / scroll effect
              const element = document.getElementById(`chunk-${docName}`);
              if (element) {
                element.scrollIntoView({ behavior: 'smooth' });
              }
            }}
            title="Inspect source location"
          >
            📄 {docName}
          </span>
        );
      }
      return part;
    });
  };

  return (
    <div className="dashboard-container">
      {/* 1. Left Sidebar (Workspace Switcher & Document List) */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <h2>Waldenburg</h2>
          {user && (
            <div className="user-badge">
              <span>{user.username} (sandbox)</span>
              <span className="logout-link" onClick={handleLogout}>Logout</span>
            </div>
          )}
        </div>

        <div className="workspace-section">
          <div className="section-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span>Active Workspace</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button 
                onClick={() => setShowNewWorkspaceForm(!showNewWorkspaceForm)}
                title="Create Workspace"
                style={{
                  background: 'rgba(0, 0, 0, 0.04)',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '10px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  color: 'var(--colors-ink)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '3px 8px',
                  borderRadius: 'var(--rounded-pill)',
                  transition: 'background 0.2s'
                }}
                onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(0, 0, 0, 0.08)'}
                onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'rgba(0, 0, 0, 0.04)'}
              >
                ➕ Add
              </button>
              <button 
                onClick={handleRenameWorkspace}
                title="Rename active workspace"
                style={{
                  background: 'rgba(0, 0, 0, 0.04)',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '10px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  color: 'var(--colors-ink)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '3px 8px',
                  borderRadius: 'var(--rounded-pill)',
                  transition: 'background 0.2s'
                }}
                onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(0, 0, 0, 0.08)'}
                onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'rgba(0, 0, 0, 0.04)'}
              >
                ✏️ Rename
              </button>
            </div>
          </div>
          
          <div style={{ position: 'relative', marginBottom: '12px' }}>
            <select
              className="workspace-select"
              value={activeWorkspaceId}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
              style={{ paddingRight: '24px' }}
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          </div>

          {showNewWorkspaceForm && (
            <form onSubmit={handleCreateWorkspace} className="new-workspace-form">
              <input
                type="text"
                className="input-field"
                style={{ height: '36px', fontSize: '14px' }}
                placeholder="Workspace name..."
                value={newWorkspaceName}
                onChange={(e) => setNewWorkspaceName(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" style={{ height: '36px', padding: '0 12px' }}>
                Create
              </button>
            </form>
          )}
        </div>

        {/* Document Ingestion & Storage */}
        <div className="docs-section">
          <div className="section-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Documents ({documents.length})</span>
          </div>
          
          <ul className="docs-list">
            {documents.length === 0 ? (
              <li style={{ fontSize: '13px', color: 'var(--colors-muted)', textAlign: 'center', padding: '12px 0' }}>
                No documents uploaded.
              </li>
            ) : (
              documents.map((doc) => (
                <li key={doc.id} className="doc-item">
                  <div className="doc-info">
                    <span className="doc-name" title={doc.name}>{doc.name}</span>
                    <span className="doc-size">{(doc.size / 1024).toFixed(1)} KB</span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <span className="badge">Grounded</span>
                    <button 
                      onClick={() => handleDeleteDocument(doc.id, doc.name)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--colors-muted)',
                        cursor: 'pointer',
                        fontSize: '14px',
                        padding: '0 4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '4px',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseOver={(e) => e.currentTarget.style.color = 'var(--colors-semantic-error)'}
                      onMouseOut={(e) => e.currentTarget.style.color = 'var(--colors-muted)'}
                      title="Delete document and chunks"
                    >
                      ✕
                    </button>
                  </div>
                </li>
              ))
            )}
          </ul>

          <div className="upload-zone" onClick={() => fileInputRef.current?.click()}>
            <span>{uploading ? 'Processing vector tags...' : 'Upload Document (.txt, .md)'}</span>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".txt,.md"
              disabled={uploading}
            />
            {uploadStatus && (
              <div className={`upload-status ${uploadStatus.success ? 'upload-status-success' : 'upload-status-error'}`}>
                {uploadStatus.message}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* 2. Chat Assistant Column (Center) */}
      <main className="chat-panel">
        <header className="chat-header">
          <div>
            <h1 style={{ fontSize: '28px' }}>AI Assistant</h1>
            <span style={{ fontSize: '13px', color: 'var(--colors-muted)' }}>
              Grounded exclusively in {workspaces.find((w) => w.id === activeWorkspaceId)?.name}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button 
              className="btn btn-outline" 
              style={{ height: '32px', padding: '0 12px', fontSize: '12px' }}
              onClick={() => {
                setMessages([]);
                setLastDebugChunks([]);
              }}
              disabled={messages.length === 0}
            >
              Clear Chat
            </button>
            <button 
              className="btn btn-outline" 
              style={{ height: '32px', padding: '0 12px', fontSize: '12px' }}
              onClick={() => setShowDebugPanel(!showDebugPanel)}
            >
              {showDebugPanel ? 'Hide Debug' : 'Show RAG Debug'}
            </button>
          </div>
        </header>

        {/* Chat Feed */}
        <div className="chat-feed-container">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <h1>Waldenburg Editorial RAG</h1>
              <p>Ask questions grounded strictly in this workspace's document store. The assistant will refuse to answer if the details are missing or belong to another workspace.</p>
              
              <div className="sample-queries-grid">
                <div 
                  className="sample-query-card"
                  onClick={() => setInputMessage("What is the secret passcode here?")}
                >
                  <strong>Ask for the passcode</strong>
                  <div style={{ color: 'var(--colors-muted)', fontSize: '12px', marginTop: '4px' }}>Tests if the preloaded text is correctly retrieved.</div>
                </div>
                <div 
                  className="sample-query-card"
                  onClick={() => setInputMessage("Create a task to build a deployment pipeline in my to-do list.")}
                >
                  <strong>Create a new task</strong>
                  <div style={{ color: 'var(--colors-muted)', fontSize: '12px', marginTop: '4px' }}>Triggers the model function calling side effect.</div>
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg, index) => (
              <div
                key={index}
                className={`chat-bubble ${
                  msg.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-assistant'
                }`}
              >
                {msg.role === 'user' ? (
                  msg.content
                ) : (
                  <div>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{parseMessageCitations(msg.content)}</div>
                    
                    {msg.retrievedChunks && msg.retrievedChunks.length > 0 && (
                      <div className="citations-list">
                        <div className="citations-title">Sources Cited:</div>
                        {Array.from(new Set(msg.retrievedChunks.map((c: any) => c.documentName))).map((name: any, i) => (
                          <div key={i} style={{ fontSize: '11px' }}>
                            • {name}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          {sendingMessage && (
            <div className="chat-loading">
              <span>Thinking</span>
              <div className="dot-pulse"></div>
              <div className="dot-pulse dot-pulse-2"></div>
              <div className="dot-pulse dot-pulse-3"></div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Input box */}
        <form onSubmit={handleSendMessage} className="chat-input-container">
          <input
            type="text"
            className="chat-input"
            placeholder="Type your question or request..."
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            disabled={sendingMessage || !activeWorkspaceId}
          />
          <button type="submit" className="btn-send" disabled={sendingMessage || !inputMessage.trim()}>
            ➔
          </button>
        </form>

        {/* Retrieval Debug Panel */}
        {showDebugPanel && (
          <div className="debug-panel">
            <div className="debug-header" onClick={() => setShowDebugPanel(false)}>
              <span>🔍 pgvector Retrieval Audit (Last Query)</span>
              <span>✕</span>
            </div>
            <div className="debug-content">
              {lastDebugChunks.length === 0 ? (
                <div style={{ color: 'var(--colors-muted)', textAlign: 'center', padding: '12px' }}>
                  No vector search logs yet. Submit a query to see pgvector match stats.
                </div>
              ) : (
                lastDebugChunks.map((chunk, idx) => (
                  <div key={idx} id={`chunk-${chunk.documentName}`} className="debug-chunk-card">
                    <div className="debug-meta">
                      <span>Doc: <strong>{chunk.documentName}</strong></span>
                      <span>Cosine Similarity: <strong className="debug-score">{(chunk.similarity * 100).toFixed(1)}%</strong></span>
                    </div>
                    <pre className="debug-snippet">{chunk.content}</pre>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>

      {/* 3. Side effects Pane (Right Column - Tasks & Logs) */}
      <aside className="right-sidebar">
        {/* Workspace Task Board */}
        <section className="right-sidebar-section">
          <div className="section-label">Tasks / Action side-effects</div>
          <ul className="tasks-list">
            {tasks.length === 0 ? (
              <div className="empty-state">
                <h3 style={{ fontSize: '15px' }}>No Tasks Recorded</h3>
                <span style={{ fontSize: '12px' }}>Tell the assistant to "Create a task to..." to watch it log side-effects here.</span>
              </div>
            ) : (
              tasks.map((task) => (
                <li key={task.id} className="task-card">
                  <div className="task-title-row">
                    <span className="task-title">{task.title}</span>
                  </div>
                  {task.description && <div className="task-desc">{task.description}</div>}
                  <div className="task-footer">
                    <span className={`task-status status-${task.status}`}>
                      {task.status.replace('_', ' ')}
                    </span>
                    <span
                      className="btn-task-action"
                      onClick={() => handleToggleTaskStatus(task.id, task.status)}
                    >
                      Cycle Status
                    </span>
                  </div>
                </li>
              ))
            )}
          </ul>
        </section>

        {/* Agent Tool Call Logs */}
        <section className="right-sidebar-section">
          <div className="section-label">Agent Tool Audit Log</div>
          <ul className="logs-list">
            {toolCalls.length === 0 ? (
              <div className="empty-state">
                <h3 style={{ fontSize: '15px' }}>No Tool Calls Logged</h3>
                <span style={{ fontSize: '12px' }}>When the assistant decides to run a tool, execution states will trace here.</span>
              </div>
            ) : (
              toolCalls.map((log) => (
                <li
                  key={log.id}
                  className={`log-item log-item-${
                    log.status === 'success' ? 'success' : log.status === 'failed' ? 'failed' : 'running'
                  }`}
                >
                  <div className="log-header">
                    <span className="log-name">🛠️ {log.toolName}</span>
                    <span className="log-time">
                      {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--colors-muted)' }}>
                    Status: {log.status}
                  </div>
                  <div className="log-args">
                    <strong>Args:</strong> {JSON.stringify(log.arguments)}
                    {log.result && (
                      <>
                        <br />
                        <strong>Result:</strong> {JSON.stringify(log.result)}
                      </>
                    )}
                  </div>
                </li>
              ))
            )}
          </ul>
        </section>
      </aside>
    </div>
  );
}
