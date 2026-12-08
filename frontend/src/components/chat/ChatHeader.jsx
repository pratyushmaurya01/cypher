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
import { useTheme } from '../../context/ThemeContext';

export const ChatHeader = ({ activeProject, onBackToLanding, onClearChat, authEmail, onOpenAuth, onLogout }) => {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="h-14 bg-black/20 backdrop-blur-md border-b border-white/[0.18] shadow-[0_4px_24px_rgba(0,0,0,0.5),inset_0_-1px_0_0_rgba(255,255,255,0.22)] sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6 transition-all">
      
      {/* Left: Project title & Back to home */}
      <div className="flex items-center gap-3">
        <button
          onClick={onBackToLanding}
          className="flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white px-2.5 py-1 rounded-lg border border-white/20 hover:border-white/40 bg-white/[0.04] hover:bg-white/[0.1] transition-all cursor-pointer shadow-[inset_0_1px_0_0_rgba(255,255,255,0.3)]"
          title="Back to Landing page"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Home</span>
        </button>

        <div className="h-3.5 w-px bg-white/20" />

        <div className="flex items-center gap-2 text-xs font-medium text-zinc-100">
          <FolderGit2 className="w-4 h-4 text-white" />
          <span className="font-semibold text-white tracking-tight">
            {activeProject ? activeProject.name : "Select or Upload a Repository"}
          </span>
          {activeProject && (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-100 bg-white/[0.08] border border-white/30 px-2 py-0.5 rounded-md backdrop-blur-md shadow-[inset_0_1px_0_0_rgba(255,255,255,0.35)]">
              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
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
            className="flex items-center gap-1.5 text-xs text-zinc-300 hover:text-red-300 px-2.5 py-1.5 rounded-lg border border-white/15 hover:border-red-400/40 bg-white/[0.04] hover:bg-red-500/10 transition-all cursor-pointer"
            title="Clear chat history for this repository"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear Chat</span>
          </button>
        )}
        {authEmail ? (
          <div className="flex items-center gap-1.5">
            <span className="hidden md:inline text-[11px] text-zinc-300 bg-white/[0.06] border border-white/15 px-2 py-1 rounded-lg">
              {authEmail}
            </span>
            <button
              onClick={onLogout}
              className="flex items-center gap-1 text-xs text-zinc-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-white/15 hover:border-white/35 bg-white/[0.04] hover:bg-white/[0.1] transition-all cursor-pointer"
              title="Log out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        ) : (
          <button
            onClick={onOpenAuth}
            className="flex items-center gap-1.5 text-xs text-zinc-200 hover:text-white px-2.5 py-1.5 rounded-lg border border-white/20 hover:border-white/40 bg-white/[0.06] hover:bg-white/[0.12] transition-all cursor-pointer"
            title="Optional Sign In / Register"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign In</span>
          </button>
        )}
        <button 
          onClick={toggleTheme}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08] border border-transparent hover:border-white/10 transition-all cursor-pointer"
          title="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-zinc-200" />}
        </button>
      </div>

    </header>
  );
};
