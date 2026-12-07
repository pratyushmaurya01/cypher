import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

const sizes = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  className,
  preventClose,
}: {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  children: React.ReactNode
  footer?: React.ReactNode
  size?: keyof typeof sizes
  className?: string
  preventClose?: boolean
}) {
  useEffect(() => {
    if (!open) return
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !preventClose) onClose()
    }
    window.addEventListener('keydown', handler)
    return () => {
      document.body.style.overflow = original
      window.removeEventListener('keydown', handler)
    }
  }, [open, onClose, preventClose])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/65 p-4 backdrop-blur-sm sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !preventClose) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'animate-scale-in my-auto w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--panel)] shadow-2xl',
          sizes[size],
          className,
        )}
      >
        {title ? (
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text)]">{title}</h2>
              {description ? (
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-3)]">
                  {description}
                </p>
              ) : null}
            </div>
            {!preventClose ? (
              <button
                type="button"
                onClick={onClose}
                className="rounded-md p-1.5 text-[var(--text-3)] transition-colors hover:bg-[var(--panel-3)] hover:text-[var(--text)]"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--panel-2)]/60 px-5 py-3.5 rounded-b-2xl">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
