import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, Copy } from 'lucide-react'
import { cn, copyToClipboard } from '@/lib/utils'

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await copyToClipboard(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-deep)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--panel-2)]/70 px-3 py-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-4)]">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-3)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
        >
          {copied ? <Check className="h-3 w-3 text-[var(--success)]" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-[12px] leading-relaxed">
        <code className="font-mono text-[var(--text-2)]">{code}</code>
      </pre>
    </div>
  )
}

export function Markdown({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  return (
    <div className={cn('markdown-body', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre: ({ children }) => <>{children}</>,
          code: ({ className: codeClass, children, ...props }) => {
            const text = String(children ?? '')
            const match = /language-([\w-]+)/.exec(codeClass ?? '')
            const isBlock = Boolean(match) || text.includes('\n')
            if (isBlock) {
              return <CodeBlock language={match?.[1] ?? 'code'} code={text.replace(/\n$/, '')} />
            }
            return (
              <code className={codeClass} {...props}>
                {children}
              </code>
            )
          },
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
