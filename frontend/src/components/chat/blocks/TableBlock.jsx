import React from 'react';
import { Table as TableIcon } from 'lucide-react';

export const TableBlock = ({ 
  title = '', 
  headers = [], 
  rows = [] 
}) => {
  if (!headers || headers.length === 0) return null;

  return (
    <div className="my-3 rounded-xl overflow-hidden glass transition-all">
      {/* Title Bar */}
      {title && (
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[var(--border)] bg-[var(--glass-inset)]">
          <TableIcon className="w-4 h-4 text-[var(--text-2)]" />
          <span className="text-xs font-semibold text-[var(--text)] tracking-tight">
            {title}
          </span>
        </div>
      )}

      {/* Table Body */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--glass-inset)]">
              {headers.map((head, idx) => (
                <th 
                  key={idx}
                  className="py-2.5 px-4 font-semibold text-[var(--text)] tracking-tight"
                >
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {rows.map((row, rIdx) => (
              <tr 
                key={rIdx}
                className="hover:bg-[var(--glass-inset)] transition-colors"
              >
                {row.map((cell, cIdx) => (
                  <td 
                    key={cIdx}
                    className="py-2.5 px-4 text-[var(--text-2)] font-mono text-xs sm:text-[13px]"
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
