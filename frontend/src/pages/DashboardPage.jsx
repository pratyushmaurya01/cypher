import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Network,
  Route,
  FolderGit2,
  Code2,
  MessageSquare,
  Upload,
  Trash2,
  RefreshCw,
  LogOut,
  Send,
  Loader2,
  AlertTriangle,
  Skull,
  Search,
  CheckCircle2,
  GitBranch,
  FileCode2,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { GraphCanvas, classifyEntity } from '../components/GraphCanvas';

export function DashboardPage({ onGoHome }) {
  const { user, logout } = useAuth();
  const [repos, setRepos] = useState([]);
  const [selectedRepo, setSelectedRepo] = useState(null);
  const [activeNav, setActiveNav] = useState('overview'); // 'overview' | 'repos' | 'routes' | 'source' | 'chat'
  const [loadingRepos, setLoadingRepos] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [repoName, setRepoName] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [error, setError] = useState('');

  // Graph & Entities state
  const [graphOverview, setGraphOverview] = useState(null);
  const [entities, setEntities] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [circularDeps, setCircularDeps] = useState([]);
  const [deadCode, setDeadCode] = useState([]);
  const [selectedNode, setSelectedNode] = useState(null);
  const [inspectorTab, setInspectorTab] = useState('plain'); // 'plain' | 'details' | 'source' | 'related'
  const [audienceMode, setAudienceMode] = useState('non-tech'); // 'non-tech' | 'dev'
  const [chatPersona, setChatPersona] = useState('non-tech'); // 'non-tech' | 'senior'
  const [copiedCode, setCopiedCode] = useState(false);
  const [nodeSource, setNodeSource] = useState('');
  const [loadingGraph, setLoadingGraph] = useState(false);

  // Global search
  const [searchQuery, setSearchQuery] = useState('');
  const [symbolResult, setSymbolResult] = useState(null);

  // Source viewer state
  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState('');
  const [fileContent, setFileContent] = useState('');
  const [loadingSource, setLoadingSource] = useState(false);

  // Chat state
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [sendingChat, setSendingChat] = useState(false);

  const repoId = selectedRepo?.repository_id || selectedRepo?.id || selectedRepo?.repo_id;

  // Compute accurate AST counts (using Neo4j overview with entity-level fallback)
  const computedCounts = React.useMemo(() => {
    const modCount = entities.filter((e) => classifyEntity(e) === 'module').length;
    const clsCount = entities.filter((e) => classifyEntity(e) === 'class').length;
    const fnCount = entities.filter((e) => classifyEntity(e) === 'function').length;
    return {
      modules: graphOverview?.total_modules || modCount || files.length,
      classes: graphOverview?.total_classes || clsCount,
      functions: graphOverview?.total_functions || fnCount,
      calls: graphOverview?.total_calls || Math.max(0, fnCount - 1),
    };
  }, [graphOverview, entities, files]);

  const handleExportReport = () => {
    const name = selectedRepo?.name || repoId || 'repository';
    const md = [
      `# Cypher Architecture Report: ${name}`,
      ``,
      `## Overview`,
      `- **Modules / Files**: ${computedCounts.modules}`,
      `- **Classes**: ${computedCounts.classes}`,
      `- **Functions / Methods**: ${computedCounts.functions}`,
      `- **Call Edges**: ${computedCounts.calls}`,
      `- **HTTP Routes**: ${routes.length}`,
      `- **Circular Dependencies**: ${circularDeps.length}`,
      `- **Dead Code Candidates**: ${deadCode.length}`,
      ``,
      `## Files`,
      ...files.map((f) => `- \`${f}\``),
      ``,
      `## Dead Code Candidates`,
      ...(deadCode.length
        ? deadCode.map((d) => `- \`${d.name || d.qualified_name}\` (${d.file_path || 'unknown'})`)
        : ['- None detected']),
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}-architecture-report.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadRepos = async () => {
    setLoadingRepos(true);
    setError('');
    try {
      const data = await api.listRepos();
      const list = Array.isArray(data) ? data : data.repositories || [];
      setRepos(list);
      if (list.length > 0 && !selectedRepo) {
        setSelectedRepo(list[0]);
      }
    } catch (err) {
      setError(err.message || 'Failed to load repositories');
    } finally {
      setLoadingRepos(false);
    }
  };

  useEffect(() => {
    loadRepos();
  }, []);

  const loadGraphData = async () => {
    if (!repoId) return;
    setLoadingGraph(true);
    setError('');
    try {
      const [ov, ent, rt, cd, dc] = await Promise.allSettled([
        api.getGraphOverview(repoId),
        api.listFiles(repoId),
        api.getRoutes(repoId),
        api.getCircularDeps(repoId),
        api.getDeadCode(repoId),
      ]);
      if (ov.status === 'fulfilled') setGraphOverview(ov.value);
      if (ent.status === 'fulfilled') {
        const rawEnt = Array.isArray(ent.value) ? ent.value : ent.value?.entities || [];
        setEntities(rawEnt);
        const uniquePaths = [
          ...new Set(
            rawEnt
              .map((f) => (typeof f === 'string' ? f : f.file_path || f.path || f.name || f.qualified_name))
              .filter(Boolean)
          ),
        ];
        setFiles(uniquePaths);
      }
      if (rt.status === 'fulfilled') setRoutes(Array.isArray(rt.value) ? rt.value : rt.value?.routes || []);
      if (cd.status === 'fulfilled') setCircularDeps(Array.isArray(cd.value) ? cd.value : cd.value?.cycles || []);
      if (dc.status === 'fulfilled') setDeadCode(Array.isArray(dc.value) ? dc.value : dc.value?.candidates || []);
    } catch (err) {
      setError(err.message || 'Failed to load graph');
    } finally {
      setLoadingGraph(false);
    }
  };

  useEffect(() => {
    if (repoId) {
      loadGraphData();
    }
  }, [repoId]);

  useEffect(() => {
    if (activeNav === 'source' && files.length > 0 && !selectedFile) {
      openFile(files[0]);
    }
  }, [activeNav, files]);

  const handleSelectNode = async (node) => {
    setSelectedNode(node);
    setNodeSource('');
    const filePath = node?.raw?.file_path || node?.raw?.path;
    if (repoId && filePath) {
      try {
        const res = await api.getFileContent(repoId, filePath);
        setNodeSource(typeof res === 'string' ? res : res?.content || '');
      } catch {
        setNodeSource('');
      }
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const res = await api.uploadRepo(file, repoName || file.name.replace(/\.zip$/i, ''));
      setRepoName('');
      await loadRepos();
      if (res?.repository_id || res?.id || res?.repo_id) {
        setSelectedRepo(res);
        setActiveNav('overview');
      }
    } catch (err) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleGithubImport = async (e) => {
    e.preventDefault();
    if (!githubUrl.trim()) return;
    setUploading(true);
    setError('');
    try {
      const res = await api.uploadGithubRepo(githubUrl.trim());
      setGithubUrl('');
      await loadRepos();
      if (res?.repository_id || res?.id || res?.repo_id) {
        setSelectedRepo(res);
        setActiveNav('overview');
      }
    } catch (err) {
      setError(err.message || 'GitHub import failed');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteRepo(id);
      const next = repos.filter((r) => (r.repository_id || r.id || r.repo_id) !== id);
      setRepos(next);
      if (repoId === id) {
        setSelectedRepo(next[0] || null);
      }
    } catch (err) {
      setError(err.message || 'Delete failed');
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!repoId || !searchQuery.trim()) return;
    try {
      const [callers, callees] = await Promise.allSettled([
        api.getCallers(repoId, searchQuery.trim()),
        api.getCallees(repoId, searchQuery.trim()),
      ]);
      setSymbolResult({
        symbol: searchQuery.trim(),
        callers: callers.status === 'fulfilled' ? callers.value : [],
        callees: callees.status === 'fulfilled' ? callees.value : [],
      });
      setSelectedNode({
        id: 'search',
        type: 'function',
        label: searchQuery.trim(),
        sub: 'Symbol Lookup',
        raw: {
          name: searchQuery.trim(),
          callers: callers.status === 'fulfilled' ? callers.value : [],
          callees: callees.status === 'fulfilled' ? callees.value : [],
        },
      });
      setInspectorTab('related');
    } catch (err) {
      setError(err.message);
    }
  };

  const openFile = async (path) => {
    if (!repoId || !path) return;
    setSelectedFile(path);
    setLoadingSource(true);
    try {
      const res = await api.getFileContent(repoId, path);
      setFileContent(typeof res === 'string' ? res : res?.content || JSON.stringify(res, null, 2));
    } catch (err) {
      setFileContent(`Error loading file: ${err.message}`);
    } finally {
      setLoadingSource(false);
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!repoId || !chatInput.trim() || sendingChat) return;
    const query = chatInput.trim();
    setChatInput('');
    const nextMessages = [...messages, { role: 'user', content: query }];
    setMessages(nextMessages);
    setSendingChat(true);
    try {
      const res = await api.chat(repoId, query, messages);
      const reply = res?.answer || res?.response || res?.message || JSON.stringify(res);
      setMessages([...nextMessages, { role: 'assistant', content: reply }]);
    } catch (err) {
      setMessages([...nextMessages, { role: 'assistant', content: `Error: ${err.message}` }]);
    } finally {
      setSendingChat(false);
    }
  };

  const navItems = [
    { id: 'overview', label: 'Overview & Graph', icon: LayoutDashboard },
    { id: 'repos', label: 'Repositories', icon: FolderGit2 },
    { id: 'routes', label: 'APIs & Insights', icon: Route },
    { id: 'source', label: 'Files & Code', icon: Code2 },
    { id: 'chat', label: 'AI RAG Chat', icon: MessageSquare },
  ];

  return (
    <div className="min-h-screen bg-[#050811] text-slate-100 flex">
      {/* LEFT SIDEBAR */}
      <aside className="w-60 border-r border-slate-800/80 bg-[#080c17] flex flex-col justify-between shrink-0">
        <div>
          <button
            type="button"
            onClick={onGoHome}
            className="w-full px-5 py-4 flex items-center gap-2.5 border-b border-slate-800/80 text-left hover:bg-slate-900/60 transition-colors"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white">
              C
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight">Cypher</div>
              <div className="text-[11px] text-slate-400">Codebase Intelligence</div>
            </div>
          </button>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveNav(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/70'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Analyzed Repo Card */}
        <div className="p-3 border-t border-slate-800/80">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Analyzed Repository</div>
            <div className="font-semibold text-slate-200 flex items-center gap-1.5 truncate">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              {selectedRepo?.name || 'None selected'}
            </div>
            <div className="text-slate-400 flex items-center gap-1">
              <GitBranch className="w-3 h-3" /> Status: {selectedRepo?.status || 'idle'}
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TOP HEADER */}
        <header className="h-14 border-b border-slate-800/80 bg-[#080c17]/90 px-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-semibold text-sm truncate">
              {selectedRepo?.name || 'No Repository'}
            </span>
            {selectedRepo && (
              <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <CheckCircle2 className="w-3 h-3" /> Indexed Successfully
              </span>
            )}
          </div>

          <form onSubmit={handleSearch} className="flex-1 max-w-md">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search function callers & callees..."
                className="w-full rounded-lg border border-slate-800 bg-slate-900/80 pl-9 pr-3 py-1.5 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </form>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 hidden sm:inline">{user?.email}</span>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-slate-800 hover:bg-red-500/10 hover:text-red-400 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </header>

        {/* CONTENT */}
        <main className="flex-1 p-5 overflow-auto space-y-5">
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-400 flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          {/* OVERVIEW & VISUAL GRAPH */}
          {activeNav === 'overview' && (
            <>
              {/* Executive Plain-English Summary */}
              <div className="rounded-xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/40 via-[#080c17] to-slate-900/40 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-indigo-400 font-semibold">
                      Executive Codebase Summary
                    </div>
                    <h2 className="text-base font-bold mt-0.5">
                      What Does {selectedRepo?.name || 'This Project'} Do?
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-lg border border-slate-800 bg-[#050811] p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setAudienceMode('non-tech')}
                        className={`px-3 py-1 rounded-md font-medium transition-colors ${
                          audienceMode === 'non-tech' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Non-Technical View
                      </button>
                      <button
                        type="button"
                        onClick={() => setAudienceMode('dev')}
                        className={`px-3 py-1 rounded-md font-medium transition-colors ${
                          audienceMode === 'dev' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Developer View
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportReport}
                      className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200"
                    >
                      Export Report (.md)
                    </button>
                  </div>
                </div>

                {audienceMode === 'non-tech' ? (
                  <div className="grid gap-4 md:grid-cols-3 text-xs">
                    <div className="rounded-lg border border-slate-800/80 bg-[#050811]/70 p-3.5 space-y-1.5">
                      <div className="font-semibold text-indigo-300">1. Purpose & Capabilities</div>
                      <p className="text-slate-300 leading-relaxed">
                        This Python application organizes its logic across <strong>{computedCounts.modules}</strong> file(s) with{' '}
                        <strong>{computedCounts.classes}</strong> core component(s) and <strong>{computedCounts.functions}</strong> automated actions.
                        {routes.length > 0
                          ? ` It exposes ${routes.length} web API endpoint(s) for external requests.`
                          : ' It runs as a standalone script or desktop/CLI utility.'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-800/80 bg-[#050811]/70 p-3.5 space-y-1.5">
                      <div className="font-semibold text-emerald-300">2. Step-by-Step Flow</div>
                      <p className="text-slate-300 leading-relaxed">
                        <strong>Input / Trigger</strong> → <strong>Core Processing</strong> ({computedCounts.functions} functions) →{' '}
                        <strong>Output / Result</strong>.
                        {deadCode.length > 0
                          ? ` Note: ${deadCode.length} unused function(s) were flagged for cleanup.`
                          : ' All detected functions are actively connected.'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-800/80 bg-[#050811]/70 p-3.5 space-y-1.5">
                      <div className="font-semibold text-amber-300">3. Project Health Score</div>
                      <p className="text-slate-300 leading-relaxed">
                        Circular Dependencies: <strong>{circularDeps.length}</strong> • Dead Code:{' '}
                        <strong>{deadCode.length}</strong> • Health:{' '}
                        <span className={circularDeps.length === 0 ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                          {circularDeps.length === 0 ? 'Good (Clean Architecture)' : 'Needs Refactoring'}
                        </span>
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-300 font-mono bg-[#050811]/70 rounded-lg p-3 border border-slate-800">
                    AST Summary: {computedCounts.modules} Modules | {computedCounts.classes} Classes |{' '}
                    {computedCounts.functions} Functions | {computedCounts.calls} Call Edges | {routes.length} Routes |{' '}
                    {circularDeps.length} Cycles | {deadCode.length} Dead Code Candidates
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
                <div className="xl:col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Network className="w-4 h-4 text-indigo-400" />
                      Architecture & Knowledge Graph
                    </div>
                    <button
                      type="button"
                      onClick={loadGraphData}
                      disabled={loadingGraph}
                      className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border border-slate-800 hover:bg-slate-900"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingGraph ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>

                  <GraphCanvas
                    repoName={selectedRepo?.name || repoId}
                    entities={entities}
                    routes={routes}
                    deadCode={deadCode}
                    selectedNode={selectedNode}
                    onSelectNode={handleSelectNode}
                  />
                </div>

                {/* RIGHT INSPECTOR PANEL */}
                <div className="rounded-xl border border-slate-800 bg-[#080c17] p-4 flex flex-col h-[466px]">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                    <div className="font-semibold text-sm truncate">
                      {selectedNode ? selectedNode.label : 'Node Inspector'}
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                      {selectedNode?.sub || 'Click a node'}
                    </span>
                  </div>

                  <div className="flex gap-3 border-b border-slate-800 text-xs mt-2">
                    {[
                      { id: 'plain', label: 'Plain-English' },
                      { id: 'details', label: 'Details' },
                      { id: 'source', label: 'Source' },
                      { id: 'related', label: 'Related' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setInspectorTab(t.id)}
                        className={`pb-2 font-medium border-b-2 ${
                          inspectorTab === t.id
                            ? 'border-indigo-500 text-indigo-400'
                            : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 overflow-auto pt-3 text-xs">
                    {!selectedNode ? (
                      <p className="text-slate-400">
                        Click any node in the Knowledge Graph or search a symbol above to inspect its plain-English role, details, source code, and relationships.
                      </p>
                    ) : inspectorTab === 'plain' ? (
                      <div className="space-y-3 text-slate-300 leading-relaxed">
                        <p>
                          <strong>{selectedNode.label}</strong> is a <strong>{selectedNode.sub}</strong> in{' '}
                          <span className="font-mono text-indigo-300">
                            {selectedNode.raw?.file_path || selectedRepo?.name || 'this repository'}
                          </span>
                          .
                        </p>
                        {selectedNode.raw?.docstring && (
                          <div className="rounded-lg border border-slate-800 bg-[#050811] p-2.5 text-slate-300">
                            {selectedNode.raw.docstring}
                          </div>
                        )}
                        {selectedNode.raw?.is_dead_code && (
                          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-300">
                            Flagged as a Dead Code Candidate (no incoming calls detected).
                          </div>
                        )}
                      </div>
                    ) : inspectorTab === 'details' ? (
                      <pre className="text-slate-300 whitespace-pre-wrap font-mono">
                        {JSON.stringify(selectedNode.raw, null, 2)}
                      </pre>
                    ) : inspectorTab === 'source' ? (
                      <div className="space-y-2">
                        {nodeSource && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(nodeSource);
                              setCopiedCode(true);
                              setTimeout(() => setCopiedCode(false), 1500);
                            }}
                            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200"
                          >
                            {copiedCode ? 'Copied!' : 'Copy Code'}
                          </button>
                        )}
                        <pre className="text-slate-300 whitespace-pre font-mono">
                          {nodeSource || 'No source preview available for this node.'}
                        </pre>
                      </div>
                    ) : (
                      <pre className="text-slate-300 whitespace-pre-wrap font-mono">
                        {JSON.stringify(symbolResult || selectedNode.raw, null, 2)}
                      </pre>
                    )}
                  </div>
                </div>
              </div>

              {/* BOTTOM OVERVIEW & INSIGHTS */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-800 bg-[#080c17] p-4">
                  <div className="text-sm font-semibold mb-3">Repository Overview</div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-xl font-bold text-indigo-400">{computedCounts.modules}</div>
                      <div className="text-slate-400">Modules</div>
                    </div>
                    <div>
                      <div className="text-xl font-bold text-purple-400">{computedCounts.functions}</div>
                      <div className="text-slate-400">Functions</div>
                    </div>
                    <div>
                      <div className="text-xl font-bold text-sky-400">{computedCounts.classes}</div>
                      <div className="text-slate-400">Classes</div>
                    </div>
                    <div>
                      <div className="text-xl font-bold text-emerald-400">{computedCounts.calls}</div>
                      <div className="text-slate-400">Call Edges</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#080c17] p-4">
                  <div className="text-sm font-semibold mb-3">Key Insights</div>
                  <ul className="space-y-2 text-xs text-slate-300">
                    <li className="flex items-center gap-2">
                      <Route className="w-3.5 h-3.5 text-emerald-400" />
                      {routes.length} API Endpoints detected
                    </li>
                    <li className="flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      {circularDeps.length} Circular Dependencies
                    </li>
                    <li className="flex items-center gap-2">
                      <Skull className="w-3.5 h-3.5 text-rose-400" />
                      {deadCode.length} Dead Code Candidates
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#080c17] p-4 flex flex-col justify-between">
                  <div>
                    <div className="text-sm font-semibold mb-2 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-indigo-400" />
                      AI Codebase Assistant
                    </div>
                    <p className="text-xs text-slate-400">
                      Ask Gemini RAG about architecture, functions, or bugs in {selectedRepo?.name || 'your repo'}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav('chat')}
                    className="mt-3 w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
                  >
                    Open AI RAG Chat →
                  </button>
                </div>
              </div>
            </>
          )}

          {/* REPOSITORIES */}
          {activeNav === 'repos' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-800 bg-[#080c17] p-6 space-y-4">
                <h2 className="text-lg font-semibold">Import Python Repository</h2>
                <form onSubmit={handleGithubImport} className="flex flex-wrap items-center gap-3">
                  <input
                    type="url"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/owner/repo"
                    className="rounded-lg border border-slate-800 bg-[#050811] px-3 py-2 text-sm flex-1 min-w-64 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={uploading || !githubUrl.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-medium"
                  >
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderGit2 className="w-4 h-4" />}
                    Import from GitHub
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-800">
                  <input
                    type="text"
                    value={repoName}
                    onChange={(e) => setRepoName(e.target.value)}
                    placeholder="Optional repository name"
                    className="rounded-lg border border-slate-800 bg-[#050811] px-3 py-2 text-sm w-64 focus:outline-none focus:border-indigo-500"
                  />
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer">
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    {uploading ? 'Uploading & Analyzing...' : 'Select ZIP File'}
                    <input type="file" accept=".zip" onChange={handleUpload} className="hidden" disabled={uploading} />
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#080c17] p-6">
                <h2 className="text-lg font-semibold mb-4">Your Repositories</h2>
                {loadingRepos ? (
                  <div className="text-sm text-slate-400">Loading...</div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {repos.map((repo) => {
                      const id = repo.repository_id || repo.id || repo.repo_id;
                      const isSelected = id === repoId;
                      return (
                        <div
                          key={id}
                          onClick={() => {
                            setSelectedRepo(repo);
                            setActiveNav('overview');
                          }}
                          className={`rounded-xl border p-4 cursor-pointer transition-all ${
                            isSelected
                              ? 'border-indigo-500 bg-indigo-500/10'
                              : 'border-slate-800 bg-[#050811] hover:border-indigo-500/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-semibold text-sm">{repo.name || id}</h3>
                              <p className="text-xs text-slate-400 mt-1">Status: {repo.status || 'ready'}</p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(id);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* APIS & INSIGHTS */}
          {activeNav === 'routes' && (
            <div className="grid gap-5 md:grid-cols-3">
              <div className="rounded-xl border border-slate-800 bg-[#080c17] p-5 flex flex-col">
                <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <Route className="w-4 h-4 text-emerald-400" /> HTTP Routes ({routes.length})
                </h3>
                <div className="space-y-2 overflow-auto max-h-[65vh]">
                  {routes.length === 0 ? (
                    <p className="text-xs text-slate-400">No FastAPI/Flask HTTP routes detected.</p>
                  ) : (
                    routes.map((r, i) => (
                      <div key={i} className="rounded-lg border border-slate-800 bg-[#050811] p-3 text-xs space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-semibold">
                            {r.method || 'GET'}
                          </span>
                          <span className="font-mono text-slate-200 truncate">{r.path || r.url}</span>
                        </div>
                        {r.function && <div className="text-slate-400">Handler: {r.function}</div>}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#080c17] p-5 flex flex-col">
                <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" /> Circular Dependencies ({circularDeps.length})
                </h3>
                <div className="space-y-2 overflow-auto max-h-[65vh]">
                  {circularDeps.length === 0 ? (
                    <p className="text-xs text-slate-400">No circular dependencies detected.</p>
                  ) : (
                    circularDeps.map((c, i) => (
                      <div key={i} className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200 font-mono">
                        {Array.isArray(c) ? c.join(' → ') : JSON.stringify(c)}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#080c17] p-5 flex flex-col">
                <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <Skull className="w-4 h-4 text-rose-400" /> Dead Code Candidates ({deadCode.length})
                </h3>
                <div className="space-y-2 overflow-auto max-h-[65vh]">
                  {deadCode.length === 0 ? (
                    <p className="text-xs text-slate-400">No dead code candidates detected.</p>
                  ) : (
                    deadCode.map((d, i) => (
                      <div key={i} className="rounded-lg border border-slate-800 bg-[#050811] p-3 text-xs space-y-1">
                        <div className="font-semibold text-rose-300 font-mono">
                          {d.name || d.qualified_name || JSON.stringify(d)}
                        </div>
                        {d.file_path && <div className="text-slate-400 truncate">{d.file_path}</div>}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* FILES & CODE VIEWER */}
          {activeNav === 'source' && (
            <div className="grid gap-4 md:grid-cols-4 h-[75vh]">
              <div className="rounded-xl border border-slate-800 bg-[#080c17] p-3 overflow-auto">
                <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-400 mb-2 px-2">
                  Files ({files.length})
                </h3>
                <div className="space-y-1">
                  {files.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => openFile(p)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 truncate ${
                        selectedFile === p ? 'bg-indigo-600 text-white' : 'hover:bg-slate-900 text-slate-300'
                      }`}
                    >
                      <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{p}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="md:col-span-3 rounded-xl border border-slate-800 bg-[#080c17] p-4 overflow-auto flex flex-col">
                <div className="text-xs font-mono text-slate-400 pb-2 mb-2 border-b border-slate-800">
                  {selectedFile || 'Select a file to view source'}
                </div>
                {loadingSource ? (
                  <div className="flex items-center gap-2 text-sm text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading...
                  </div>
                ) : (
                  <div className="text-xs font-mono leading-relaxed overflow-auto flex-1 text-slate-200">
                    {(fileContent || '').split('\n').map((line, idx) => (
                      <div key={idx} className="flex hover:bg-slate-900/60 px-2">
                        <span className="w-10 shrink-0 select-none text-slate-500 text-right pr-3">
                          {idx + 1}
                        </span>
                        <span className="whitespace-pre">{line}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AI RAG CHAT */}
          {activeNav === 'chat' && (
            <div className="rounded-xl border border-slate-800 bg-[#080c17] flex flex-col h-[75vh]">
              <div className="p-4 border-b border-slate-800 font-semibold text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                Ask Cypher AI about {selectedRepo?.name || repoId || 'your repository'}
              </div>
              <div className="flex-1 p-4 overflow-y-auto space-y-3">
                {messages.length === 0 && (
                  <div className="space-y-3">
                    <p className="text-sm text-slate-400">
                      Ask anything about the codebase architecture, functions, routes, or dependencies:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        'Explain the overall architecture of this project',
                        'List all main functions and what they do',
                        'Are there any potential bugs or dead code?',
                      ].map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => setChatInput(prompt)}
                          className="text-xs px-3 py-1.5 rounded-full border border-slate-700 bg-slate-900/70 hover:border-indigo-500 text-slate-300 transition-colors"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {messages.map((m, i) => (
                  <div
                    key={i}
                    className={`max-w-3xl rounded-xl px-4 py-3 text-sm whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'ml-auto bg-indigo-600 text-white'
                        : 'bg-[#050811] border border-slate-800 text-slate-200'
                    }`}
                  >
                    {m.content}
                  </div>
                ))}
                {sendingChat && (
                  <div className="inline-flex items-center gap-2 text-sm text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin" /> Thinking...
                  </div>
                )}
              </div>
              <form onSubmit={handleSendChat} className="p-3 border-t border-slate-800 flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask a question about this repository..."
                  className="flex-1 rounded-lg border border-slate-800 bg-[#050811] px-3 py-2 text-sm focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={sendingChat || !repoId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
