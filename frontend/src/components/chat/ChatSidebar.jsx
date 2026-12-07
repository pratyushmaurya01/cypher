import React, { useState, useEffect, useRef } from 'react';
import { 
  PanelLeftClose, 
  PanelLeft, 
  FolderGit2, 
  Trash2,
  UploadCloud,
  MoreHorizontal,
  Pin
} from 'lucide-react';

export const ChatSidebar = ({ 
  isOpen, 
  onToggle, 
  projects = [], 
  activeProjectId, 
  onSelectProject, 
  onOpenUploadModal,
  onClearProjects,
  onTogglePinProject,
  onDeleteProject
}) => {
  // Context popup menu state with precise screen coordinates
  const [activeMenu, setActiveMenu] = useState(null); // { id, top, left }
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const menuRef = useRef(null);

  // Close popup if clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setActiveMenu(null);
        setIsConfirmingDelete(false);
      }
    };
    const handleScrollOrResize = () => {
      if (activeMenu) {
        setActiveMenu(null);
        setIsConfirmingDelete(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [activeMenu]);

  const handleOpenMenu = (e, pId) => {
    e.stopPropagation();
    setIsConfirmingDelete(false);

    if (activeMenu?.id === pId) {
      setActiveMenu(null);
      return;
    }

    // Get exact bounding box of the three-dots button
    const rect = e.currentTarget.getBoundingClientRect();
    setActiveMenu({
      id: pId,
      top: rect.top,
      left: rect.right + 8, // Place floating popup to the right of the button
    });
  };

  const handlePin = (e, pId) => {
    e.stopPropagation();
    onTogglePinProject?.(pId);
    setActiveMenu(null);
    setIsConfirmingDelete(false);
  };

  const handleDeleteClick = (e) => {
    e.stopPropagation();
    setIsConfirmingDelete(true);
  };

  const handleConfirmDelete = (e, pId) => {
    e.stopPropagation();
    onDeleteProject?.(pId);
    setActiveMenu(null);
    setIsConfirmingDelete(false);
  };

  // Sort pinned projects to top
  const sortedProjects = [...projects].sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (!a.isPinned && b.isPinned) return 1;
    return 0;
  });

  const activeProjectItem = projects.find(p => p.id === activeMenu?.id);

  return (
    <>
      {/* Mobile Backdrop overlay */}
      {isOpen && (
        <div 
          onClick={onToggle}
          className="fixed inset-0 bg-black/70 z-40 md:hidden backdrop-blur-xs transition-opacity"
        />
      )}

      {/* 
        ChatGPT-style Sidebar with Keen Crystal Glassmorphism:
        High-transparency glass chassis with sharp silver bevels
      */}
      <aside className={`fixed top-0 left-0 h-full bg-black/25 backdrop-blur-md border-r border-white/20 shadow-[inset_-1px_0_0_0_rgba(255,255,255,0.2),4px_0_24px_rgba(0,0,0,0.5)] z-40 flex flex-col justify-between select-none transition-all duration-200 ${
        isOpen ? 'w-[250px]' : 'w-[60px]'
      }`}>
        <div className="flex flex-col flex-1 min-h-0">
          
          {/* Top Row: Sidebar Toggle Button */}
          <div className="h-14 px-3 flex items-center justify-between border-b border-white/[0.12]">
            <button 
              onClick={onToggle}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] border border-transparent hover:border-white/20 transition-all cursor-pointer shrink-0"
              title={isOpen ? "Collapse sidebar" : "Open sidebar"}
            >
              {isOpen ? <PanelLeftClose className="w-5 h-5" /> : <PanelLeft className="w-5 h-5" />}
            </button>

            {isOpen && (
              <span className="font-bold text-base tracking-tight bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent truncate pr-2">
                Cypher
              </span>
            )}
          </div>

          {/* New Upload Button */}
          <div className="p-2.5">
            <button 
              onClick={onOpenUploadModal}
              className={`flex items-center justify-center gap-2 py-2.5 bg-white/[0.04] hover:bg-white/[0.09] text-zinc-100 rounded-xl border border-white/20 hover:border-white/40 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.3),0_2px_12px_rgba(0,0,0,0.4)] transition-all text-sm font-medium cursor-pointer ${
                isOpen ? 'w-full px-3' : 'w-10 h-10 mx-auto'
              }`}
              title="New Upload"
            >
              <UploadCloud className="w-4 h-4 text-white shrink-0" />
              {isOpen && <span>New Upload</span>}
            </button>
          </div>

          {/* Collapsed Icon Mode: Click repo icon */}
          {!isOpen && (
            <div className="flex flex-col items-center gap-2 py-2 text-zinc-400">
              {sortedProjects.map((p) => (
                <button 
                  key={p.id}
                  onClick={() => onSelectProject(p.id)}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer relative ${
                    activeProjectId === p.id 
                      ? 'bg-white/[0.1] text-white border border-white/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.35),0_2px_10px_rgba(0,0,0,0.5)]' 
                      : 'hover:text-white hover:bg-white/[0.06] border border-transparent'
                  }`}
                  title={p.name}
                >
                  <FolderGit2 className="w-4 h-4" />
                  {p.isPinned && (
                    <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.9)]" />
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Projects / Repositories List (Expanded) */}
          {isOpen && (
            <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-1">
              <div className="px-2 py-1.5 text-xs font-mono uppercase tracking-wider text-zinc-400 font-semibold">
                Repositories
              </div>

              {sortedProjects.length === 0 ? (
                <div className="h-32 flex flex-col items-center justify-center text-center px-4 text-zinc-500 text-xs">
                  <FolderGit2 className="w-5 h-5 mb-1.5 opacity-40" />
                  <span>No repositories uploaded</span>
                </div>
              ) : (
                sortedProjects.map((p) => {
                  const isMenuOpen = activeMenu?.id === p.id;
                  const isActive = activeProjectId === p.id;

                  return (
                    <div key={p.id} className="relative group/item">
                      <div
                        onClick={() => onSelectProject(p.id)}
                        className={`w-full flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-xl text-left text-sm transition-all cursor-pointer ${
                          isActive
                            ? 'bg-white/[0.08] text-white font-medium border border-white/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.35),0_4px_16px_rgba(0,0,0,0.4)] backdrop-blur-sm'
                            : 'text-zinc-300 hover:text-white hover:bg-white/[0.05] border border-transparent hover:border-white/15'
                        }`}
                      >
                        {/* Repo Details */}
                        <div className="flex items-center gap-2.5 truncate flex-1 min-w-0">
                          <FolderGit2 className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-zinc-400'}`} />
                          <div className="truncate flex-1">
                            <div className="truncate font-medium flex items-center gap-1.5">
                              <span className="truncate">{p.name}</span>
                              {p.isPinned && (
                                <Pin className="w-3 h-3 text-white shrink-0 fill-current" />
                              )}
                            </div>
                            {p.nodes ? (
                              <div className="text-[11px] font-mono text-zinc-400 truncate">
                                {p.nodes} nodes • {p.edges} edges
                              </div>
                            ) : null}
                          </div>
                        </div>

                        {/* Three Dots Button (Always visible on row) */}
                        <button
                          onClick={(e) => handleOpenMenu(e, p.id)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/[0.1] hover:text-white transition-all cursor-pointer shrink-0 ${
                            isMenuOpen 
                              ? 'bg-white/[0.14] text-white border border-white/20' 
                              : 'text-zinc-400 hover:text-zinc-100'
                          }`}
                          title="Options"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

        </div>

        {/* Sidebar Bottom: User avatar & clear option */}
        <div className="p-2.5 border-t border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-zinc-300 via-white to-zinc-400 text-black flex items-center justify-center text-xs font-bold shadow-[0_0_12px_rgba(255,255,255,0.3)] shrink-0">
              PR
            </div>
            {isOpen && (
              <span className="text-sm text-zinc-200 truncate font-medium">
                Pratyush
              </span>
            )}
          </div>

          {isOpen && projects.length > 0 && (
            <button
              onClick={onClearProjects}
              className="p-1.5 text-xs text-zinc-500 hover:text-red-400 transition-colors rounded-lg hover:bg-white/[0.06] cursor-pointer"
              title="Clear all projects"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

      </aside>

      {/* 
        GLOBAL PORTAL FLOATING POPUP:
        Keen & Transparent Crystal Glass Menu
      */}
      {activeMenu && (
        <div 
          ref={menuRef}
          style={{
            top: `${activeMenu.top}px`,
            left: `${activeMenu.left}px`,
          }}
          className="fixed z-[9999] w-48 bg-black/40 backdrop-blur-xl border border-white/30 rounded-xl shadow-[0_16px_40px_rgba(0,0,0,0.85),inset_0_1px_0_0_rgba(255,255,255,0.45)] py-1.5 text-xs text-white animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {!isConfirmingDelete ? (
            <>
              {/* Option 1: Pin / Unpin */}
              <button
                onClick={(e) => handlePin(e, activeMenu.id)}
                className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-white/[0.12] text-zinc-200 hover:text-white transition-colors cursor-pointer"
              >
                <Pin className={`w-3.5 h-3.5 ${activeProjectItem?.isPinned ? 'fill-current text-white' : ''}`} />
                <span>{activeProjectItem?.isPinned ? "Unpin repository" : "Pin repository"}</span>
              </button>

              {/* Option 2: Delete repo */}
              <button
                onClick={handleDeleteClick}
                className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-red-500/20 text-red-400 hover:text-red-200 transition-colors cursor-pointer border-t border-white/[0.12]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete repository</span>
              </button>
            </>
          ) : (
            /* Inline Confirmation Step */
            <div className="p-2.5 space-y-2">
              <div className="text-[11px] text-zinc-200 font-medium">
                Delete this repository?
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  onClick={(e) => { e.stopPropagation(); setIsConfirmingDelete(false); }}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] border border-white/20 text-zinc-200 hover:text-white text-[11px] text-center cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={(e) => handleConfirmDelete(e, activeMenu.id)}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-red-600/90 hover:bg-red-500 text-white font-medium text-[11px] text-center cursor-pointer shadow-[0_2px_10px_rgba(220,38,38,0.5)] transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
