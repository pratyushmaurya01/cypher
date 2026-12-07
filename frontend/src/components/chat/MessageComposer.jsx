import React, { useState } from 'react';
import { ArrowUp } from 'lucide-react';

export const MessageComposer = ({ onSendMessage, disabled = false }) => {
  const [input, setInput] = useState("");

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSend = () => {
    if (!input.trim() || disabled) return;
    onSendMessage(input.trim());
    setInput("");
  };

  return (
    <div className="sticky bottom-0 z-20 w-full pt-2 pb-5 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
      <div className="rounded-2xl bg-black/25 backdrop-blur-md border border-white/25 hover:border-white/40 focus-within:border-white/60 focus-within:shadow-[0_8px_32px_rgba(0,0,0,0.8),inset_0_1px_0_0_rgba(255,255,255,0.45),0_0_24px_rgba(255,255,255,0.12)] transition-all p-2.5 flex items-end gap-2.5 shadow-[0_8px_32px_rgba(0,0,0,0.7),inset_0_1px_0_0_rgba(255,255,255,0.35)]">
        
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          placeholder="Ask Cypher anything about this codebase..."
          className="flex-1 max-h-40 bg-transparent text-zinc-100 placeholder:text-zinc-500 text-[15px] sm:text-base focus:outline-none resize-none px-2.5 py-1.5 leading-relaxed font-normal"
          style={{ height: 'auto' }}
        />

        <button
          onClick={handleSend}
          disabled={!input.trim() || disabled}
          className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-tr from-zinc-200 via-white to-zinc-300 text-black font-bold shadow-[0_2px_10px_rgba(255,255,255,0.25)] hover:shadow-[0_0_16px_rgba(255,255,255,0.45)] active:scale-95 transition-all disabled:opacity-20 disabled:cursor-not-allowed disabled:shadow-none shrink-0 cursor-pointer mb-0.5"
          title="Send message"
        >
          <ArrowUp className="w-4 h-4 stroke-[2.8]" />
        </button>

      </div>

      <div className="text-center mt-2 text-xs text-zinc-500 font-mono tracking-tight">
        Cypher Code Intelligence • AST Graph & Vector Retrieval Engine
      </div>
    </div>
  );
};
