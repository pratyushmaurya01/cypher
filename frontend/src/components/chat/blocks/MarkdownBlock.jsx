import React, { useMemo } from 'react';
import { marked } from 'marked';

export const MarkdownBlock = ({ content = '' }) => {
  const htmlContent = useMemo(() => {
    if (!content) return '';
    try {
      // Configure marked for clean, GitHub-flavored markdown
      marked.setOptions({
        gfm: true,
        breaks: true,
      });
      return marked.parse(content);
    } catch (e) {
      console.warn('Error parsing markdown:', e);
      return content;
    }
  }, [content]);

  if (!content) return null;

  return (
    <div 
      className="prose prose-invert max-w-none text-[15px] sm:text-base text-zinc-200 leading-relaxed space-y-3 prose-headings:font-semibold prose-headings:text-white prose-headings:tracking-tight prose-h1:text-xl prose-h2:text-lg prose-h3:text-base prose-p:leading-relaxed prose-strong:text-white prose-strong:font-semibold prose-ul:my-2 prose-li:my-1 prose-code:text-zinc-200 prose-code:bg-white/[0.06] prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded-md prose-code:text-sm prose-code:font-mono"
      dangerouslySetInnerHTML={{ __html: htmlContent }}
    />
  );
};
