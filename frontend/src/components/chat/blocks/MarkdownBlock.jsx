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
      className="markdown-body max-w-none"
      dangerouslySetInnerHTML={{ __html: htmlContent }}
    />
  );
};
