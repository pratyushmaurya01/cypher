import React from 'react';
import { UploadCloud, FolderGit2 } from 'lucide-react';

export const WelcomeState = ({ activeProject, onOpenUploadModal }) => {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-16">
      
      {/* Silver Glass Icon Container */}
      <div className="w-16 h-16 rounded-2xl bg-white/[0.05] backdrop-blur-2xl border border-white/20 flex items-center justify-center mb-5 shadow-[0_8px_32px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.25)] group">
        {activeProject ? (
          <FolderGit2 className="w-8 h-8 text-zinc-100 drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]" />
        ) : (
          <UploadCloud className="w-8 h-8 text-zinc-100 drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]" />
        )}
      </div>

      <h2 className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-b from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent mb-3">
        {activeProject ? `Ready to explore ${activeProject.name}` : "Upload a repository to start"}
      </h2>
      
      <p className="text-sm sm:text-base text-zinc-400 max-w-md leading-relaxed mb-8">
        {activeProject 
          ? `Ask anything about ${activeProject.name}, trace cross-file call hierarchies, or simulate breaking changes.`
          : "Upload a project ZIP or paste a GitHub URL to build an AST Knowledge Graph & ChromaDB embeddings."}
      </p>

      {!activeProject && (
        <button
          onClick={onOpenUploadModal}
          className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold text-black bg-gradient-to-r from-zinc-100 via-white to-zinc-300 hover:shadow-[0_0_24px_rgba(255,255,255,0.35)] active:scale-95 transition-all shadow-lg cursor-pointer"
        >
          <UploadCloud className="w-4 h-4 stroke-[2.5]" />
          <span>New Upload</span>
        </button>
      )}

    </div>
  );
};
