import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { BlockRenderer } from './blocks/BlockRenderer';
import { MarkdownBlock } from './blocks/MarkdownBlock';

/**
 * Resilient JSON extractor that parses blocks even when Gemini leaves
 * raw unescaped quotes inside markdown or python code blocks.
 */
export const extractBlocksResilient = (raw) => {
  if (!raw || typeof raw !== 'string') return null;

  // 1. Clean code fences
  let clean = raw.trim();
  const fence = clean.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fence) clean = fence[1].trim();

  // 2. Try standard JSON.parse
  try {
    const data = JSON.parse(clean);
    if (data && Array.isArray(data.blocks) && data.blocks.length > 0) {
      return data.blocks;
    }
  } catch (e) {
    // Continue to fallback
  }

  // 3. Fallback: Block-by-block regex extraction
  // Extracts valid blocks individually even if one block has unescaped quotes
  const blocks = [];
  const blockRegex = /\{\s*["']type["']\s*:\s*["'](markdown|diagram|code|table|chart|callout|sources)["'][\s\S]*?\n\s*\}(?=,|\s*\])/gi;

  let match;
  while ((match = blockRegex.exec(clean)) !== null) {
    const blockSnippet = match[0].trim();
    const type = match[1].toLowerCase();

    let parsedBlock = null;
    try {
      parsedBlock = JSON.parse(blockSnippet);
    } catch {
      // Smart recovery for blocks with unescaped internal quotes
      if (type === 'markdown') {
        const contentMatch = blockSnippet.match(/["']content["']\s*:\s*"([\s\S]*?)"\s*\}/);
        if (contentMatch) {
          parsedBlock = { 
            type: 'markdown', 
            content: contentMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') 
          };
        }
      } else if (type === 'diagram') {
        const titleMatch = blockSnippet.match(/["']title["']\s*:\s*"([^"]*)"/);
        const codeMatch = blockSnippet.match(/["']code["']\s*:\s*"([\s\S]*?)"\s*\}/);
        if (codeMatch) {
          parsedBlock = {
            type: 'diagram',
            title: titleMatch ? titleMatch[1] : 'Flow Diagram',
            diagram_type: 'mermaid',
            code: codeMatch[1].replace(/\\n/g, '\n')
          };
        }
      } else if (type === 'code') {
        const fileMatch = blockSnippet.match(/["']file_path["']\s*:\s*"([^"]*)"/);
        const linesMatch = blockSnippet.match(/["']lines["']\s*:\s*"([^"]*)"/);
        const codeMatch = blockSnippet.match(/["']code["']\s*:\s*"([\s\S]*?)"\s*\}/);
        if (codeMatch) {
          parsedBlock = {
            type: 'code',
            language: 'python',
            file_path: fileMatch ? fileMatch[1] : '',
            lines: linesMatch ? linesMatch[1] : '',
            code: codeMatch[1].replace(/\\n/g, '\n')
          };
        }
      } else if (type === 'sources') {
        parsedBlock = { type: 'sources', title: 'Referenced Code Locations', items: [] };
      }
    }

    if (parsedBlock) {
      blocks.push(parsedBlock);
    }
  }

  return blocks.length > 0 ? blocks : null;
};

const getEffectiveBlocks = (msg) => {
  if (Array.isArray(msg.blocks) && msg.blocks.length > 0) {
    // If the only block is markdown mistakenly containing raw JSON text
    if (msg.blocks.length === 1 && msg.blocks[0].type === 'markdown') {
      const parsed = extractBlocksResilient(msg.blocks[0].content);
      if (parsed) return parsed;
    }
    return msg.blocks;
  }

  // Fallback: Check if msg.content is raw JSON string containing blocks
  if (typeof msg.content === 'string' && msg.content.includes('"blocks"')) {
    const parsed = extractBlocksResilient(msg.content);
    if (parsed) return parsed;
  }

  return null;
};

export const ActiveThread = ({ messages = [] }) => {
  const [copiedIndex, setCopiedIndex] = useState(null);

  const handleCopy = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div className="flex flex-col space-y-7 pt-4 pb-12 w-full">
      {messages.map((msg, idx) => {
        const isUser = msg.role === 'user';

        if (isUser) {
          return (
            <div key={idx} className="flex justify-end">
              <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl bg-white/[0.05] backdrop-blur-md border border-white/25 px-5 py-3 text-[15px] sm:text-base text-zinc-100 leading-relaxed shadow-[inset_0_1px_0_0_rgba(255,255,255,0.4),0_8px_32px_rgba(0,0,0,0.6)]">
                {msg.content}
              </div>
            </div>
          );
        }

        // AI Response: Determine effective blocks (from data.blocks or resilient extraction)
        const effectiveBlocks = getEffectiveBlocks(msg);

        return (
          <div key={idx} className="group relative flex flex-col space-y-2 w-full">
            {/* Dynamic Blocks or Fallback Markdown */}
            {effectiveBlocks && effectiveBlocks.length > 0 ? (
              <BlockRenderer blocks={effectiveBlocks} />
            ) : (
              <MarkdownBlock content={msg.content} />
            )}

            {/* Subtle bottom action toolbar */}
            <div className="flex items-center gap-2 pt-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                onClick={() => handleCopy(msg.content, idx)}
                className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-all py-1 px-2 rounded-lg hover:bg-white/[0.08] border border-transparent hover:border-white/10 cursor-pointer"
                title="Copy response text"
              >
                {copiedIndex === idx ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-[11px] text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-zinc-400" />
                    <span className="text-[11px]">Copy response</span>
                  </>
                )}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
