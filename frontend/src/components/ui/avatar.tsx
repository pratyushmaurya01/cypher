import { cn, initials } from '@/lib/utils'

export function Avatar({
  email,
  name,
  size = 'md',
  className,
}: {
  email?: string | null
  name?: string | null
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
}) {
  const sizes = {
    xs: 'h-6 w-6 text-[9px]',
    sm: 'h-7 w-7 text-[10px]',
    md: 'h-8 w-8 text-[11px]',
    lg: 'h-11 w-11 text-sm',
  }
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] font-semibold',
        'metal-fill shadow-sm',
        sizes[size],
        className,
      )}
      aria-hidden="true"
    >
      {initials(name || email)}
    </span>
  )
}
