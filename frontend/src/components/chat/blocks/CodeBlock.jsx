import React, { useState } from 'react';
import { Copy, Check, FileCode2, Terminal } from 'lucide-react';

export const CodeBlock = ({ 
  code = '', 
  language = 'python', 
  file_path = '', 
  lines = '' 
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const codeLines = code.split('\n');

  return (
    <div className="my-3 rounded-xl overflow-hidden glass transition-all">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[var(--border)] bg-[var(--glass-inset)]">
        <div className="flex items-center gap-2 truncate min-w-0">
          <div className="w-5 h-5 rounded flex items-center justify-center bg-[var(--glass-inset)] text-[var(--text-2)]">
            {file_path ? <FileCode2 className="w-3.5 h-3.5" /> : <Terminal className="w-3.5 h-3.5" />}
          </div>
          {file_path ? (
            <span className="font-mono text-xs text-[var(--text)] font-medium truncate">
              {file_path}
            </span>
          ) : (
            <span className="font-mono text-xs text-[var(--text-3)] uppercase tracking-wider">
              {language}
            </span>
          )}
          {lines && (
            <span className="text-[10px] font-mono text-[var(--text-3)] bg-[var(--glass-inset)] border border-[var(--border)] px-1.5 py-0.5 rounded">
              Lines {lines}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] font-mono text-[var(--text-3)] uppercase tracking-wider bg-[var(--glass-inset)] px-1.5 py-0.5 rounded border border-[var(--border)]">
            {language}
          </span>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 text-xs text-[var(--text-3)] hover:text-[var(--text)] px-2 py-1 rounded hover:bg-[var(--panel-hover)] border border-transparent hover:border-[var(--border-strong)] transition-all cursor-pointer"
            title="Copy code snippet"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                <span className="text-[11px] text-[var(--success)]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="text-[11px]">Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Code Body with Line Numbers */}
      <div className="p-3 overflow-x-auto text-xs sm:text-[13px] font-mono leading-relaxed select-text">
        <table className="w-full border-collapse">
          <tbody>
            {codeLines.map((line, idx) => (
              <tr key={idx} className="hover:bg-[var(--glass-inset)] transition-colors">
                <td className="w-8 pr-3 text-right text-[var(--text-4)] select-none text-[11px] align-top">
                  {idx + 1}
                </td>
                <td className="text-[var(--text)] whitespace-pre">
                  {line || ' '}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
