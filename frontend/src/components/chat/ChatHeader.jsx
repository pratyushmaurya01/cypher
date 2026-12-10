import React from 'react';
import { 
  ArrowLeft, 
  Sun, 
  Moon,
  FolderGit2,
  CheckCircle2,
  Trash2,
  LogIn,
  LogOut
} from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';

export const ChatHeader = ({ activeProject, onBackToLanding, onClearChat, authEmail, onOpenAuth, onLogout }) => {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="h-14 glass-chrome border-b border-[var(--border-strong)] sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6 transition-all">
      
      {/* Left: Project title & Back to home */}
      <div className="flex items-center gap-3">
        <button
          onClick={onBackToLanding}
          className="flex items-center gap-1.5 text-xs text-[var(--text-2)] hover:text-[var(--text)] px-2.5 py-1 rounded-lg border border-[var(--border-strong)] hover:border-[var(--border-accent)] bg-[var(--glass-inset)] hover:bg-[var(--panel-hover)] transition-all cursor-pointer"
          title="Back to Landing page"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Home</span>
        </button>

        <div className="h-3.5 w-px bg-[var(--border-strong)]" />

        <div className="flex items-center gap-2 text-xs font-medium text-[var(--text)]">
          <FolderGit2 className="w-4 h-4 text-[var(--text)]" />
          <span className="font-semibold text-[var(--text)] tracking-tight">
            {activeProject ? activeProject.name : "Select or Upload a Repository"}
          </span>
          {activeProject && (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--text)] bg-[var(--glass-inset)] border border-[var(--border-strong)] px-2 py-0.5 rounded-md backdrop-blur-md">
              <CheckCircle2 className="w-3 h-3 text-[var(--success)]" />
              AST Ready
            </span>
          )}
        </div>
      </div>

      {/* Right: Clear Chat & Theme Toggle */}
      <div className="flex items-center gap-2">
        {activeProject && onClearChat && (
          <button
            onClick={onClearChat}
            className="flex items-center gap-1.5 text-xs text-[var(--text-2)] hover:text-[var(--danger)] px-2.5 py-1.5 rounded-lg border border-[var(--border)] hover:border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[var(--glass-inset)] hover:bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] transition-all cursor-pointer"
            title="Clear chat history for this repository"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear Chat</span>
          </button>
        )}
        {authEmail ? (
          <div className="flex items-center gap-1.5">
            <span className="hidden md:inline text-[11px] text-[var(--text-2)] bg-[var(--glass-inset)] border border-[var(--border)] px-2 py-1 rounded-lg">
              {authEmail}
            </span>
            <button
              onClick={onLogout}
              className="flex items-center gap-1 text-xs text-[var(--text-2)] hover:text-[var(--text)] px-2.5 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--border-accent)] bg-[var(--glass-inset)] hover:bg-[var(--panel-hover)] transition-all cursor-pointer"
              title="Log out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        ) : (
          <button
            onClick={onOpenAuth}
            className="flex items-center gap-1.5 text-xs text-[var(--text)] hover:text-[var(--text)] px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] hover:border-[var(--border-accent)] bg-[var(--glass-inset)] hover:bg-[var(--panel-hover)] transition-all cursor-pointer"
            title="Optional Sign In / Register"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign In</span>
          </button>
        )}
        <button 
          onClick={toggleTheme}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--glass-inset)] border border-transparent hover:border-[var(--border)] transition-all cursor-pointer"
          title="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-[var(--text-2)]" /> : <Moon className="w-4 h-4 text-[var(--text)]" />}
        </button>
      </div>

    </header>
  );
};
