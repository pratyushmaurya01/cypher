import React from 'react';
import { MarkdownBlock } from './MarkdownBlock';
import { CodeBlock } from './CodeBlock';
import { DiagramBlock } from './DiagramBlock';
import { TableBlock } from './TableBlock';
import { ChartBlock } from './ChartBlock';
import { CalloutBlock } from './CalloutBlock';
import { SourcesBlock } from './SourcesBlock';

export const BlockRenderer = ({ blocks = [] }) => {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col space-y-3.5 w-full">
      {blocks.map((block, index) => {
        if (!block || typeof block !== 'object') return null;

        switch (block.type) {
          case 'markdown':
            return <MarkdownBlock key={index} content={block.content} />;

          case 'code':
            return (
              <CodeBlock 
                key={index}
                code={block.code}
                language={block.language}
                file_path={block.file_path}
                lines={block.lines}
              />
            );

          case 'diagram':
            return (
              <DiagramBlock 
                key={index}
                code={block.code}
                title={block.title}
                diagram_type={block.diagram_type}
              />
            );

          case 'table':
            return (
              <TableBlock 
                key={index}
                title={block.title}
                headers={block.headers}
                rows={block.rows}
              />
            );

          case 'chart':
            return (
              <ChartBlock 
                key={index}
                chart_type={block.chart_type}
                title={block.title}
                data={block.data}
              />
            );

          case 'callout':
            return (
              <CalloutBlock 
                key={index}
                variant={block.variant}
                title={block.title}
                content={block.content}
              />
            );

          case 'sources':
            return (
              <SourcesBlock 
                key={index}
                title={block.title}
                items={block.items}
              />
            );

          default:
            // Graceful fallback: if it has content, render as markdown
            if (block.content) {
              return <MarkdownBlock key={index} content={block.content} />;
            }
            return null;
        }
      })}
    </div>
  );
};
