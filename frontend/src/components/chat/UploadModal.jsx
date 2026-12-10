import React, { useState, useRef } from 'react';
import { apiUrl, authFetch } from '../../config/api';
import { 
  X, 
  UploadCloud, 
  FolderArchive, 
  GitBranch, 
  Check, 
  Loader2, 
  FileCode2, 
  AlertCircle 
} from 'lucide-react';

export const UploadModal = ({ isOpen, onClose, onUploadSuccess }) => {
  const [activeTab, setActiveTab] = useState('zip'); // 'zip' or 'github'
  const [selectedFile, setSelectedFile] = useState(null);
  const [githubUrl, setGithubUrl] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStep, setProgressStep] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const handleFileDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.name.endsWith('.zip')) {
        setSelectedFile(file);
        setErrorMsg('');
      } else {
        setErrorMsg('Please select a valid .zip repository archive.');
      }
    }
  };

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.name.endsWith('.zip')) {
        setSelectedFile(file);
        setErrorMsg('');
      } else {
        setErrorMsg('Please select a valid .zip repository archive.');
      }
    }
  };

  const handleDone = async () => {
    setErrorMsg('');

    if (activeTab === 'zip' && !selectedFile) {
      setErrorMsg('Please upload a ZIP file first.');
      return;
    }

    if (activeTab === 'github' && !githubUrl.trim()) {
      setErrorMsg('Please enter a GitHub repository URL.');
      return;
    }

    setIsProcessing(true);

    if (activeTab === 'zip') {
      try {
        setProgressStep('Uploading ZIP archive...');
        const formData = new FormData();
        formData.append('file', selectedFile);

        // Upload and trigger real AST + Neo4j + ChromaDB analysis
        setProgressStep('Parsing AST syntax trees & extracting symbols...');
        
        const response = await authFetch('/api/v1/repository/upload-and-analyze', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.detail || `Upload failed with status ${response.status}`);
        }

        setProgressStep('Constructing Neo4j Knowledge Graph...');
        const data = await response.json();
        
        setProgressStep('Done!');
        setTimeout(() => {
          setIsProcessing(false);
          onUploadSuccess({
            id: data.repository_id || `repo_${Date.now()}`,
            name: selectedFile.name.replace('.zip', ''),
            pyCount: data.summary?.python_files_analyzed || 0,
            nodes: data.summary?.nodes_created || 0,
            edges: data.summary?.relationships_created || 0,
          });
          onClose();
        }, 500);

      } catch (err) {
        setIsProcessing(false);
        setProgressStep('');
        setErrorMsg(err.message || 'Upload or analysis failed. Please check the ZIP file and backend logs.');
      }
    } else {
      // Real GitHub repo import via FastAPI
      try {
        setProgressStep('Cloning & analyzing GitHub repository...');
        const response = await authFetch('/api/v1/repository/import-github', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: githubUrl.trim() }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.detail || `GitHub import failed with status ${response.status}`);
        }

        const data = await response.json();
        setIsProcessing(false);
        onUploadSuccess({
          id: data.repository_id,
          name: data.repository_name || githubUrl.split('/').pop()?.replace('.git', '') || 'github-repo',
          pyCount: data.summary?.python_files_analyzed || 0,
          nodes: data.summary?.nodes_created || 0,
          edges: data.summary?.relationships_created || 0,
        });
        onClose();
      } catch (err) {
        setIsProcessing(false);
        setProgressStep('');
        setErrorMsg(err.message || 'GitHub import failed.');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* 1. Backdrop with high blur */}
      <div 
        onClick={!isProcessing ? onClose : undefined}
        className="fixed inset-0 bg-[var(--scrim)] backdrop-blur-md transition-opacity"
      />

      <div className="glass-popup relative w-full max-w-lg rounded-2xl overflow-hidden z-10 text-[var(--text)] animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] bg-[var(--glass-inset)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--glass-inset)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--text)]">
              <UploadCloud className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)] tracking-tight">Upload Repository</h3>
              <p className="text-[11px] text-[var(--text-2)]">Index your codebase into Cypher AST Knowledge Graph</p>
            </div>
          </div>

          {!isProcessing && (
            <button 
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] border border-transparent hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          
          {/* Active processing / Loader State */}
          {isProcessing ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
              <div className="relative">
                <Loader2 className="w-10 h-10 text-[var(--text)] animate-spin" />
                <div className="absolute inset-0 blur-lg bg-[var(--border-strong)]" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-medium text-[var(--text)]">{progressStep}</h4>
                <p className="text-xs text-[var(--text-2)] font-mono">Building Neo4j nodes & ChromaDB vector embeddings</p>
              </div>
            </div>
          ) : (
            <>
              {/* Tab Selector: Upload ZIP vs GitHub */}
              <div className="flex p-1 rounded-xl bg-[var(--glass-inset)] border border-[var(--border-strong)] backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => { setActiveTab('zip'); setErrorMsg(''); }}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    activeTab === 'zip'
                      ? 'bg-[var(--panel-hover)] text-[var(--text)] border border-[var(--border-strong)] '
                      : 'text-[var(--text-2)] hover:text-[var(--text)]'
                  }`}
                >
                  <FolderArchive className="w-3.5 h-3.5" />
                  <span>Upload ZIP</span>
                </button>

                <button
                  type="button"
                  onClick={() => { setActiveTab('github'); setErrorMsg(''); }}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    activeTab === 'github'
                      ? 'bg-[var(--panel-hover)] text-[var(--text)] border border-[var(--border-strong)] '
                      : 'text-[var(--text-2)] hover:text-[var(--text)]'
                  }`}
                >
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                    <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                  </svg>
                  <span>GitHub Repo</span>
                </button>
              </div>

              {/* Tab 1: ZIP Upload Dropzone */}
              {activeTab === 'zip' && (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleFileDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-[var(--border-strong)] hover:border-[var(--border-accent)] rounded-xl p-8 text-center cursor-pointer transition-all bg-[var(--glass-inset)] hover:bg-[var(--glass-inset)] group backdrop-blur-md"
                >
                  <input 
                    ref={fileInputRef} 
                    type="file" 
                    accept=".zip" 
                    onChange={handleFileSelect} 
                    className="hidden" 
                  />

                  {selectedFile ? (
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-12 h-12 rounded-xl bg-[var(--panel-hover)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--text)]">
                        <FileCode2 className="w-6 h-6" />
                      </div>
                      <div className="text-xs font-medium text-[var(--text)]">{selectedFile.name}</div>
                      <div className="text-[11px] text-[var(--text-2)] font-mono">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • Ready to analyze
                      </div>
                      <span className="text-[11px] text-[var(--text)] underline pt-1 font-medium">Change file</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-10 h-10 rounded-xl bg-[var(--glass-inset)] border border-[var(--border-strong)] group-hover:bg-[var(--panel-hover)] flex items-center justify-center text-[var(--text)] group-hover:text-[var(--text)] transition-all">
                        <UploadCloud className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-medium text-[var(--text)]">
                        Drag & drop repository ZIP, or <span className="text-[var(--text)] underline font-semibold">browse</span>
                      </div>
                      <p className="text-[11px] text-[var(--text-3)]">
                        Supports Python projects (.py). Up to 50MB.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: GitHub URL Input Box */}
              {activeTab === 'github' && (
                <div className="space-y-3">
                  <label className="text-xs font-medium text-[var(--text)]">
                    GitHub Repository URL
                  </label>
                  <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[var(--glass-inset)] border border-[var(--border-strong)] focus-within:border-[var(--border-accent)] transition-all">
                    <svg className="w-4 h-4 text-[var(--text-3)] shrink-0 fill-current" viewBox="0 0 24 24">
                      <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                    </svg>
                    <input 
                      type="url"
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                      placeholder="https://github.com/username/project"
                      className="w-full bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-4)] focus:outline-none font-mono"
                    />
                  </div>
                  <p className="text-[11px] text-[var(--text-3)]">
                    Cypher will clone the public branch and run AST knowledge graph ingestion.
                  </p>
                </div>
              )}

              {/* Error Callout */}
              {errorMsg && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] text-[var(--danger)] text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </>
          )}

        </div>

        {/* Modal Footer with Done Button */}
        {!isProcessing && (
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[var(--border)] bg-[var(--glass-inset)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] border border-transparent hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleDone}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold btn btn-primary active:scale-95 transition-all shadow-md cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Done</span>
            </button>
          </div>
        )}

      </div>
    </div>
  );
};
