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
    <div className="my-3 rounded-xl overflow-hidden border border-white/20 bg-black/40 backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.6),inset_0_1px_0_0_rgba(255,255,255,0.25)] transition-all">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/[0.12] bg-white/[0.04]">
        <div className="flex items-center gap-2 truncate min-w-0">
          <div className="w-5 h-5 rounded flex items-center justify-center bg-white/[0.08] text-zinc-300">
            {file_path ? <FileCode2 className="w-3.5 h-3.5" /> : <Terminal className="w-3.5 h-3.5" />}
          </div>
          {file_path ? (
            <span className="font-mono text-xs text-zinc-200 font-medium truncate">
              {file_path}
            </span>
          ) : (
            <span className="font-mono text-xs text-zinc-400 uppercase tracking-wider">
              {language}
            </span>
          )}
          {lines && (
            <span className="text-[10px] font-mono text-zinc-400 bg-white/[0.06] border border-white/10 px-1.5 py-0.5 rounded">
              Lines {lines}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider bg-white/[0.05] px-1.5 py-0.5 rounded border border-white/10">
            {language}
          </span>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white px-2 py-1 rounded hover:bg-white/[0.1] border border-transparent hover:border-white/20 transition-all cursor-pointer"
            title="Copy code snippet"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[11px] text-emerald-400">Copied</span>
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
              <tr key={idx} className="hover:bg-white/[0.03] transition-colors">
                <td className="w-8 pr-3 text-right text-zinc-600 select-none text-[11px] align-top">
                  {idx + 1}
                </td>
                <td className="text-zinc-200 whitespace-pre">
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
