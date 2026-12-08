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
    <div className="w-full pt-3 pb-1 bg-[var(--bg)] shrink-0">
      <div className="rounded-xl bg-[var(--panel)] border border-[var(--border-strong)] focus-within:border-[var(--accent)] transition-colors px-3 py-2 flex items-end gap-2">
        
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          placeholder="Ask anything about this repository…"
          className="flex-1 max-h-36 bg-transparent text-[var(--text)] placeholder:text-[var(--text-4)] text-sm focus:outline-none resize-none py-1.5 leading-relaxed"
          style={{ height: 'auto' }}
        />

        <button
          onClick={handleSend}
          disabled={!input.trim() || disabled}
          className="flex items-center justify-center w-8 h-8 rounded-lg bg-[var(--accent)] text-white hover:opacity-90 active:scale-95 transition-all disabled:opacity-30 disabled:cursor-not-allowed shrink-0 cursor-pointer"
          title="Send message"
        >
          <ArrowUp className="w-4 h-4 stroke-[2.2]" />
        </button>

      </div>
    </div>
  );
};
