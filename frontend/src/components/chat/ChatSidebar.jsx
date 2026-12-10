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
          className="fixed inset-0 bg-[var(--scrim)] z-40 md:hidden backdrop-blur-xs transition-opacity"
        />
      )}

      {/* 
        ChatGPT-style Sidebar with Keen Crystal Glassmorphism:
        High-transparency glass chassis with sharp silver bevels
      */}
      <aside className={`fixed top-0 left-0 h-full glass-chrome border-r border-[var(--border-strong)]  z-40 flex flex-col justify-between select-none transition-all duration-200 ${
        isOpen ? 'w-[250px]' : 'w-[60px]'
      }`}>
        <div className="flex flex-col flex-1 min-h-0">
          
          {/* Top Row: Sidebar Toggle Button */}
          <div className="h-14 px-3 flex items-center justify-between border-b border-[var(--border)]">
            <button 
              onClick={onToggle}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--glass-inset)] border border-transparent hover:border-[var(--border-strong)] transition-all cursor-pointer shrink-0"
              title={isOpen ? "Collapse sidebar" : "Open sidebar"}
            >
              {isOpen ? <PanelLeftClose className="w-5 h-5" /> : <PanelLeft className="w-5 h-5" />}
            </button>

            {isOpen && (
              <span className="font-bold text-base tracking-tight text-[var(--text)] truncate pr-2">
                Cypher
              </span>
            )}
          </div>

          {/* New Upload Button */}
          <div className="p-2.5">
            <button 
              onClick={onOpenUploadModal}
              className={`flex items-center justify-center gap-2 py-2.5 bg-[var(--glass-inset)] hover:bg-[var(--glass-inset)] text-[var(--text)] rounded-xl border border-[var(--border-strong)] hover:border-[var(--border-accent)]  transition-all text-sm font-medium cursor-pointer ${
                isOpen ? 'w-full px-3' : 'w-10 h-10 mx-auto'
              }`}
              title="New Upload"
            >
              <UploadCloud className="w-4 h-4 text-[var(--text)] shrink-0" />
              {isOpen && <span>New Upload</span>}
            </button>
          </div>

          {/* Collapsed Icon Mode: Click repo icon */}
          {!isOpen && (
            <div className="flex flex-col items-center gap-2 py-2 text-[var(--text-3)]">
              {sortedProjects.map((p) => (
                <button 
                  key={p.id}
                  onClick={() => onSelectProject(p.id)}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer relative ${
                    activeProjectId === p.id 
                      ? 'bg-[var(--panel-hover)] text-[var(--text)] border border-[var(--border-strong)]'
                      : 'hover:text-[var(--text)] hover:bg-[var(--glass-inset)] border border-transparent'
                  }`}
                  title={p.name}
                >
                  <FolderGit2 className="w-4 h-4" />
                  {p.isPinned && (
                    <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Projects / Repositories List (Expanded) */}
          {isOpen && (
            <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-1">
              <div className="px-2 py-1.5 text-xs font-mono uppercase tracking-wider text-[var(--text-3)] font-semibold">
                Repositories
              </div>

              {sortedProjects.length === 0 ? (
                <div className="h-32 flex flex-col items-center justify-center text-center px-4 text-[var(--text-4)] text-xs">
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
                            ? 'bg-[var(--glass-inset)] text-[var(--text)] font-medium border border-[var(--border-strong)]  backdrop-blur-sm'
                            : 'text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--glass-inset)] border border-transparent hover:border-[var(--border)]'
                        }`}
                      >
                        {/* Repo Details */}
                        <div className="flex items-center gap-2.5 truncate flex-1 min-w-0">
                          <FolderGit2 className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--text)]' : 'text-[var(--text-3)]'}`} />
                          <div className="truncate flex-1">
                            <div className="truncate font-medium flex items-center gap-1.5">
                              <span className="truncate">{p.name}</span>
                              {p.isPinned && (
                                <Pin className="w-3 h-3 text-[var(--text)] shrink-0 fill-current" />
                              )}
                            </div>
                            {p.nodes ? (
                              <div className="text-[11px] font-mono text-[var(--text-3)] truncate">
                                {p.nodes} nodes • {p.edges} edges
                              </div>
                            ) : null}
                          </div>
                        </div>

                        {/* Three Dots Button (Always visible on row) */}
                        <button
                          onClick={(e) => handleOpenMenu(e, p.id)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--panel-hover)] hover:text-[var(--text)] transition-all cursor-pointer shrink-0 ${
                            isMenuOpen 
                              ? 'bg-[var(--panel-hover)] text-[var(--text)] border border-[var(--border-strong)]'
                              : 'text-[var(--text-3)] hover:text-[var(--text)]'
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
        <div className="p-2.5 border-t border-[var(--border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full metal-fill flex items-center justify-center text-xs font-bold shrink-0">
              PR
            </div>
            {isOpen && (
              <span className="text-sm text-[var(--text)] truncate font-medium">
                Pratyush
              </span>
            )}
          </div>

          {isOpen && projects.length > 0 && (
            <button
              onClick={onClearProjects}
              className="p-1.5 text-xs text-[var(--text-4)] hover:text-[var(--danger)] transition-colors rounded-lg hover:bg-[var(--glass-inset)] cursor-pointer"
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
          className="fixed z-[9999] w-48 glass-popup rounded-xl py-1.5 text-xs text-[var(--text)] animate-in fade-in zoom-in-95 duration-100 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {!isConfirmingDelete ? (
            <>
              {/* Option 1: Pin / Unpin */}
              <button
                onClick={(e) => handlePin(e, activeMenu.id)}
                className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[var(--panel-hover)] text-[var(--text)] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                <Pin className={`w-3.5 h-3.5 ${activeProjectItem?.isPinned ? 'fill-current text-[var(--text)]' : ''}`} />
                <span>{activeProjectItem?.isPinned ? "Unpin repository" : "Pin repository"}</span>
              </button>

              {/* Option 2: Delete repo */}
              <button
                onClick={handleDeleteClick}
                className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger)] hover:text-[var(--danger)] transition-colors cursor-pointer border-t border-[var(--border)]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete repository</span>
              </button>
            </>
          ) : (
            /* Inline Confirmation Step */
            <div className="p-2.5 space-y-2">
              <div className="text-[11px] text-[var(--text)] font-medium">
                Delete this repository?
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  onClick={(e) => { e.stopPropagation(); setIsConfirmingDelete(false); }}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-[var(--glass-inset)] hover:bg-[var(--panel-hover)] border border-[var(--border-strong)] text-[var(--text)] hover:text-[var(--text)] text-[11px] text-center cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={(e) => handleConfirmDelete(e, activeMenu.id)}
                  className="flex-1 py-1.5 px-2 rounded-lg btn-danger font-medium text-[11px] text-center cursor-pointer transition-colors"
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
