import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  leadingIcon?: React.ReactNode
  trailing?: React.ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, leadingIcon, trailing, ...props },
  ref,
) {
  if (!leadingIcon && !trailing) {
    return <input ref={ref} className={cn('input', className)} {...props} />
  }
  return (
    <div className="relative">
      {leadingIcon ? (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-4)]">
          {leadingIcon}
        </span>
      ) : null}
      <input
        ref={ref}
        className={cn('input', leadingIcon && 'pl-9', trailing && 'pr-10', className)}
        {...props}
      />
      {trailing ? (
        <span className="absolute right-2.5 top-1/2 -translate-y-1/2">{trailing}</span>
      ) : null}
    </div>
  )
})

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn('input resize-none', className)} {...props} />
})

export function FieldError({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return <p className="mt-1.5 text-xs font-medium text-[var(--danger)]">{children}</p>
}

export function FieldHint({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return <p className="mt-1.5 text-xs text-[var(--text-3)]">{children}</p>
}
