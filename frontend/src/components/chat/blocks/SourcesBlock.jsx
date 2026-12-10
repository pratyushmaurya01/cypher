import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, FileCode2, ExternalLink } from 'lucide-react';

export const SourcesBlock = ({ 
  title = 'Referenced Sources', 
  items = [] 
}) => {
  const [expanded, setExpanded] = useState(true);

  if (!items || items.length === 0) return null;

  return (
    <div className="my-3 rounded-xl overflow-hidden glass transition-all">
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[var(--glass-inset)] hover:bg-[var(--glass-inset)] transition-colors cursor-pointer text-left"
      >
        <div className="flex items-center gap-2">
          <BookOpen className="w-3.5 h-3.5 text-[var(--text-2)]" />
          <span className="text-xs font-semibold text-[var(--text)] tracking-tight">
            {title} ({items.length})
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-[var(--text-3)]" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-[var(--text-3)]" />
        )}
      </button>

      {/* Item List */}
      {expanded && (
        <div className="p-2.5 divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {items.map((src, idx) => (
            <div 
              key={idx} 
              className="py-1.5 px-2 flex items-center justify-between gap-2 hover:bg-[var(--glass-inset)] rounded-lg transition-colors text-xs font-mono"
            >
              <div className="flex items-center gap-2 truncate min-w-0">
                <FileCode2 className="w-3.5 h-3.5 text-[var(--text-3)] shrink-0" />
                <span className="text-[var(--text)] truncate font-medium">
                  {src.file_path}
                </span>
                {src.lines && (
                  <span className="text-[10px] text-[var(--text-3)] bg-[var(--glass-inset)] px-1.5 py-0.5 rounded border border-[var(--border)] shrink-0">
                    L:{src.lines}
                  </span>
                )}
              </div>

              {src.symbol && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] text-[var(--text-2)] bg-[var(--glass-inset)] px-2 py-0.5 rounded-full border border-[var(--border)]">
                    {src.symbol}
                  </span>
                  {src.type && (
                    <span className="text-[9px] text-[var(--text-4)] uppercase tracking-wider">
                      {src.type}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
