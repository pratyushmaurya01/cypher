import React, { useState, useEffect } from 'react';
import { authFetch, clearAuthSession, getAuthEmail } from '../../config/api';
import { AuthModal } from './AuthModal';
import { ChatSidebar } from './ChatSidebar';
import { ChatHeader } from './ChatHeader';
import { WelcomeState } from './WelcomeState';
import { ActiveThread } from './ActiveThread';
import { extractBlocksResilient } from './ActiveThread';
import { MessageComposer } from './MessageComposer';
import { UploadModal } from './UploadModal';

export const ChatWorkspace = ({ onBackToLanding, embedded = false, selectedRepoId = null }) => {
  // Desktop sidebar collapsed state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  
  // Real projects list (Repositories analyzed into Cypher AST)
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const [authEmail, setAuthEmail] = useState(() => getAuthEmail());
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [activeChatId, setActiveChatId] = useState(() => {
    const repoId = selectedRepoId || localStorage.getItem('cypher_active_repo_id');
    if (!repoId) return null;
    const saved = localStorage.getItem(`cypher_active_chat_id_${repoId}`);
    return saved ? Number(saved) : null;
  });

  // 1. Fetch analyzed repositories from FastAPI on load
  const loadRepositories = async () => {
    try {
      const res = await authFetch('/api/v1/repository/my-repositories');
      if (res.ok) {
        const data = await res.json();
        setBackendOnline(true);
        if (Array.isArray(data) && data.length > 0) {
          const formatted = data.map(repo => ({
            id: repo.repository_id,
            name: repo.name,
            version: repo.current_version,
            status: repo.status,
            messages: []
          }));
          setProjects(formatted);
          const savedRepoId = localStorage.getItem('cypher_active_repo_id');
          const matched = formatted.find(p => p.id === savedRepoId);
          const targetId = matched ? matched.id : formatted[0].id;
          setActiveProjectId(targetId);
          localStorage.setItem('cypher_active_repo_id', targetId);
          return;
        } else {
          // No repositories in database: show clean fresh state
          setProjects([]);
          setActiveProjectId(null);
          localStorage.removeItem('cypher_active_repo_id');
          return;
        }
      }
    } catch (e) {
      console.warn("FastAPI backend not reachable on /api/v1 yet:", e);
      setBackendOnline(false);
      setProjects([]);
      setActiveProjectId(null);
    }
  };

  useEffect(() => {
    loadRepositories();
  }, []);

  // Sync activeProjectId and activeChatId when embedded inside AppLayout and user picks a repo/chat in Sidebar
  useEffect(() => {
    if (selectedRepoId && selectedRepoId !== activeProjectId) {
      setActiveProjectId(selectedRepoId);
      localStorage.setItem('cypher_active_repo_id', selectedRepoId);
      const savedChat = localStorage.getItem(`cypher_active_chat_id_${selectedRepoId}`);
      setActiveChatId(savedChat ? Number(savedChat) : null);
    }
  }, [selectedRepoId]);

  // Listen for chat selection or deletion triggered from Sidebar
  useEffect(() => {
    const onChatSelected = (e) => {
      const { repoId, chatId } = e.detail || {};
      if (repoId) {
        setActiveProjectId(repoId);
        setActiveChatId(chatId ?? null);
        if (chatId == null) {
          setProjects((prev) =>
            prev.map((p) => (p.id === repoId ? { ...p, messages: [] } : p))
          );
        }
      }
    };
    const onChatCleared = (e) => {
      const targetId = e.detail?.repoId || activeProjectId;
      if (targetId) {
        setProjects((prev) =>
          prev.map((p) => (p.id === targetId ? { ...p, messages: [] } : p))
        );
      }
    };
    window.addEventListener('cypher:chat-selected', onChatSelected);
    window.addEventListener('cypher:chat-cleared', onChatCleared);
    return () => {
      window.removeEventListener('cypher:chat-selected', onChatSelected);
      window.removeEventListener('cypher:chat-cleared', onChatCleared);
    };
  }, [activeProjectId]);

  // Load persisted chat history whenever activeProjectId or activeChatId changes
  useEffect(() => {
    if (!activeProjectId) return;
    let cancelled = false;
    (async () => {
      try {
        const query = activeChatId ? `?chat_id=${activeChatId}` : '';
        const res = await authFetch(`/api/v1/chat/${activeProjectId}/history${query}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (data.chat_id && !activeChatId) {
          setActiveChatId(data.chat_id);
          localStorage.setItem(`cypher_active_chat_id_${activeProjectId}`, String(data.chat_id));
        }
        const loadedMessages = Array.isArray(data.messages)
          ? data.messages.map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              blocks: Array.isArray(m.blocks) ? m.blocks : [],
            }))
          : [];
        setProjects((prev) =>
          prev.map((p) => (p.id === activeProjectId ? { ...p, messages: loadedMessages } : p))
        );
      } catch (e) {
        console.warn('Could not load chat history:', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeProjectId, activeChatId]);

  const handleClearChat = async () => {
    if (!activeProjectId) return;
    try {
      await authFetch(`/api/v1/chat/${activeProjectId}/history`, {
        method: 'DELETE',
      });
    } catch (e) {
      console.warn('Failed to clear chat history on backend:', e);
    }
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProjectId ? { ...p, messages: [] } : p))
    );
  };

  // Active project
  const activeProject = projects.find(p => p.id === activeProjectId);
  const messages = activeProject ? activeProject.messages : [];

  const handleSelectProject = (id) => {
    setActiveProjectId(id);
    if (id) {
      localStorage.setItem('cypher_active_repo_id', id);
    } else {
      localStorage.removeItem('cypher_active_repo_id');
    }
  };

  const handleUploadSuccess = (newRepo) => {
    const createdProject = {
      ...newRepo,
      messages: []
    };
    setProjects(prev => [createdProject, ...prev]);
    setActiveProjectId(createdProject.id);
    localStorage.setItem('cypher_active_repo_id', createdProject.id);
  };

  const handleSendMessage = async (text) => {
    if (!activeProjectId) {
      setUploadModalOpen(true);
      return;
    }

    // 1. Append user question to local state
    setProjects(prevProjects => 
      prevProjects.map(p => {
        if (p.id === activeProjectId) {
          return {
            ...p,
            messages: [...p.messages, { role: 'user', content: text }]
          };
        }
        return p;
      })
    );

    setIsGenerating(true);

    try {
      // 2. Real POST call to Cypher Hybrid RAG backend
      const response = await authFetch(`/api/v1/chat/${activeProjectId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, chat_id: activeChatId })
      });

      if (response.ok) {
        const data = await response.json();
        const answerText = data.answer || "No code insights generated.";

        // Resolve blocks: use data.blocks or parse from answerText if delivered as raw JSON string
        let resolvedBlocks = Array.isArray(data.blocks) && data.blocks.length > 0 ? data.blocks : [];
        if (resolvedBlocks.length === 0 && typeof answerText === 'string' && answerText.includes('"blocks"')) {
          const parsed = extractBlocksResilient(answerText);
          if (parsed) resolvedBlocks = parsed;
        }

        setProjects(prevProjects => 
          prevProjects.map(p => {
            if (p.id === activeProjectId) {
              return {
                ...p,
                messages: [
                  ...p.messages,
                  { 
                    role: 'assistant', 
                    content: answerText,
                    blocks: resolvedBlocks,
                    sources: data.sources || [],
                    diagnostics: data.retrieval_diagnostics || null
                  }
                ]
              };
            }
            return p;
          })
        );
      } else {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.detail || `Server responded with ${response.status}`);
      }
    } catch (err) {
      console.error("Chat API error:", err);
      // Clean readable feedback
      setProjects(prevProjects => 
        prevProjects.map(p => {
          if (p.id === activeProjectId) {
            return {
              ...p,
              messages: [
                ...p.messages,
                { 
                  role: 'assistant', 
                  content: `⚠️ Error reaching Cypher backend: ${err.message}\n\nPlease verify that the FastAPI backend is running on port 8000:\n\n.\venv\\Scripts\\python.exe -m uvicorn cypher.main:app --port 8000` 
                }
              ]
            };
          }
          return p;
        })
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleClearProjects = () => {
    setProjects([]);
    setActiveProjectId(null);
    localStorage.removeItem('cypher_active_repo_id');
  };

  const handleTogglePinProject = (id) => {
    setProjects(prev =>
      prev.map(p => (p.id === id ? { ...p, isPinned: !p.isPinned } : p))
    );
  };

  const handleDeleteProject = async (id) => {
    // 1. Send DELETE request to FastAPI backend to atomically wipe:
    //    - Neo4j Knowledge Graph (nodes & relationships)
    //    - ChromaDB Vector Collection & Embeddings
    //    - Relational Metadata (SQLite / PostgreSQL)
    //    - Filesystem snapshot directory
    try {
      const res = await authFetch(`/api/v1/repository/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        console.warn(`Backend responded with status ${res.status} on delete.`);
      }
    } catch (e) {
      console.warn("Backend delete request failed (server might be offline):", e);
    }

    // 2. Remove cleanly from frontend state and switch active project
    setProjects(prev => prev.filter(p => p.id !== id));
    if (activeProjectId === id) {
      const remaining = projects.filter(p => p.id !== id);
      const nextId = remaining.length > 0 ? remaining[0].id : null;
      setActiveProjectId(nextId);
      if (nextId) {
        localStorage.setItem('cypher_active_repo_id', nextId);
      } else {
        localStorage.removeItem('cypher_active_repo_id');
      }
    }
  };

  if (embedded) {
    return (
      <div className="flex flex-col h-[calc(100dvh-3.5rem)] w-full px-2 sm:px-6 overflow-hidden">
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col justify-center max-w-5xl mx-auto w-full px-2 sm:px-4">
              <WelcomeState
                activeProject={activeProject}
                onOpenUploadModal={() => setUploadModalOpen(true)}
              />
            </div>
          ) : (
            <div className="w-full">
              <ActiveThread messages={messages} />
              {isGenerating && (
                <div className="max-w-5xl mx-auto px-2 sm:px-4 flex items-center gap-2 text-xs text-[var(--text-3)] py-3 font-mono">
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-ping" />
                  <span>Thinking…</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="w-full max-w-5xl mx-auto px-2 sm:px-4 shrink-0">
          <MessageComposer
            onSendMessage={handleSendMessage}
            disabled={isGenerating}
          />
        </div>

        <UploadModal
          isOpen={uploadModalOpen}
          onClose={() => setUploadModalOpen(false)}
          onUploadSuccess={handleUploadSuccess}
        />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] flex overflow-x-hidden selection:bg-white/20 selection:text-white">
      
      {/* Ambient Silver Volumetric Canvas with Fine Grid (Reveals true glass transparency) */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        {/* Subtle geometric dot grid for see-through optical depth */}
        <div className="absolute inset-0 bg-grid-pattern opacity-20" />
        {/* Volumetric ambient silver spotlights */}
        <div className="absolute -top-24 left-1/4 w-[600px] h-[450px] rounded-full bg-gradient-to-b from-white/[0.08] via-zinc-400/[0.03] to-transparent blur-[110px]" />
        <div className="absolute top-1/3 -left-20 w-[400px] h-[550px] rounded-full bg-gradient-to-r from-zinc-200/[0.06] via-white/[0.02] to-transparent blur-[100px]" />
        <div className="absolute -bottom-24 right-1/4 w-[700px] h-[450px] rounded-full bg-gradient-to-t from-zinc-300/[0.07] via-slate-400/[0.02] to-transparent blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-10%,rgba(255,255,255,0.05),rgba(0,0,0,0.95))]" />
      </div>
      
      {/* 1. Left Sidebar: Shows Uploaded Repositories */}
      <ChatSidebar 
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={handleSelectProject}
        onOpenUploadModal={() => setUploadModalOpen(true)}
        onClearProjects={handleClearProjects}
        onTogglePinProject={handleTogglePinProject}
        onDeleteProject={handleDeleteProject}
      />

      {/* 2. Main Chat Area */}
      <div className={`flex-1 flex flex-col min-h-screen w-full transition-all duration-200 pl-[60px] ${
        sidebarOpen ? 'md:pl-[250px]' : 'md:pl-[60px]'
      }`}>
        
        {/* Top Header */}
        <ChatHeader 
          activeProject={activeProject}
          onBackToLanding={onBackToLanding}
          onClearChat={handleClearChat}
          authEmail={authEmail}
          onOpenAuth={() => setIsAuthOpen(true)}
          onLogout={() => {
            clearAuthSession();
            setAuthEmail('');
            loadRepositories();
          }}
        />

        {/* Central Chat View */}
        <div className="flex-1 flex flex-col w-full max-w-5xl mx-auto px-4 sm:px-8 lg:px-12">
          
          <div className="flex-1 flex flex-col justify-center">
            {messages.length === 0 ? (
              <WelcomeState 
                activeProject={activeProject} 
                onOpenUploadModal={() => setUploadModalOpen(true)} 
              />
            ) : (
              <div className="flex-1 overflow-y-auto">
                <ActiveThread messages={messages} />
                {isGenerating && (
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] py-2 font-mono">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-ping" />
                    <span>Querying Neo4j Knowledge Graph & ChromaDB...</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Fixed Message Composer */}
          <MessageComposer 
            onSendMessage={handleSendMessage} 
            disabled={isGenerating}
          />

        </div>

      </div>

      {/* 3. New Upload Blur Modal (ZIP upload + GitHub Repo + Real Analysis Loader) */}
      <UploadModal 
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onUploadSuccess={handleUploadSuccess}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthSuccess={(email) => {
          setAuthEmail(email);
          loadRepositories();
        }}
      />

    </div>
  );
};
