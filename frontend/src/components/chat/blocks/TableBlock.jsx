import React from 'react';
import { Table as TableIcon } from 'lucide-react';

export const TableBlock = ({ 
  title = '', 
  headers = [], 
  rows = [] 
}) => {
  if (!headers || headers.length === 0) return null;

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-white/20 bg-black/35 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.6),inset_0_1px_0_0_rgba(255,255,255,0.25)] transition-all">
      {/* Title Bar */}
      {title && (
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-white/[0.12] bg-white/[0.04]">
          <TableIcon className="w-4 h-4 text-zinc-300" />
          <span className="text-xs font-semibold text-white tracking-tight">
            {title}
          </span>
        </div>
      )}

      {/* Table Body */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-white/[0.12] bg-white/[0.05]">
              {headers.map((head, idx) => (
                <th 
                  key={idx}
                  className="py-2.5 px-4 font-semibold text-zinc-200 tracking-tight"
                >
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {rows.map((row, rIdx) => (
              <tr 
                key={rIdx}
                className="hover:bg-white/[0.04] transition-colors"
              >
                {row.map((cell, cIdx) => (
                  <td 
                    key={cIdx}
                    className="py-2.5 px-4 text-zinc-300 font-mono text-xs sm:text-[13px]"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
