import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, FileCode2, ExternalLink } from 'lucide-react';

export const SourcesBlock = ({ 
  title = 'Referenced Sources', 
  items = [] 
}) => {
  const [expanded, setExpanded] = useState(true);

  if (!items || items.length === 0) return null;

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-white/20 bg-black/30 backdrop-blur-md shadow-[0_4px_20px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.2)] transition-all">
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 bg-white/[0.03] hover:bg-white/[0.06] transition-colors cursor-pointer text-left"
      >
        <div className="flex items-center gap-2">
          <BookOpen className="w-3.5 h-3.5 text-zinc-300" />
          <span className="text-xs font-semibold text-white tracking-tight">
            {title} ({items.length})
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
        )}
      </button>

      {/* Item List */}
      {expanded && (
        <div className="p-2.5 divide-y divide-white/[0.06] border-t border-white/[0.08]">
          {items.map((src, idx) => (
            <div 
              key={idx} 
              className="py-1.5 px-2 flex items-center justify-between gap-2 hover:bg-white/[0.03] rounded-lg transition-colors text-xs font-mono"
            >
              <div className="flex items-center gap-2 truncate min-w-0">
                <FileCode2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span className="text-zinc-200 truncate font-medium">
                  {src.file_path}
                </span>
                {src.lines && (
                  <span className="text-[10px] text-zinc-400 bg-white/[0.06] px-1.5 py-0.5 rounded border border-white/10 shrink-0">
                    L:{src.lines}
                  </span>
                )}
              </div>

              {src.symbol && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] text-zinc-300 bg-white/[0.08] px-2 py-0.5 rounded-full border border-white/15">
                    {src.symbol}
                  </span>
                  {src.type && (
                    <span className="text-[9px] text-zinc-500 uppercase tracking-wider">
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
