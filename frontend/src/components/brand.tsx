import { cn } from '@/lib/utils'

export function CypherMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('h-7 w-7', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cypher-mark-gradient" x1="8" y1="6" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--text)" />
          <stop offset="0.55" stopColor="var(--accent-2)" />
          <stop offset="1" stopColor="var(--text-3)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="var(--panel-2)" />
      <rect x="0.5" y="0.5" width="63" height="63" rx="15.5" stroke="url(#cypher-mark-gradient)" strokeOpacity="0.5" />
      <circle cx="32" cy="32" r="14" stroke="url(#cypher-mark-gradient)" strokeWidth="3.5" />
      <circle cx="32" cy="18" r="4.2" fill="url(#cypher-mark-gradient)" />
      <circle cx="44.5" cy="39" r="4.2" fill="url(#cypher-mark-gradient)" />
      <circle cx="19.5" cy="39" r="4.2" fill="url(#cypher-mark-gradient)" />
      <path
        d="M32 22.2v4.6M35.6 35.4l5.6 2.3M28.4 35.4l-5.6 2.3"
        stroke="url(#cypher-mark-gradient)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function Brand({
  compact,
  className,
  tagline,
}: {
  compact?: boolean
  className?: string
  tagline?: boolean
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <CypherMark className={compact ? 'h-7 w-7' : 'h-8 w-8'} />
      {!compact ? (
        <div className="leading-none">
          <span className="text-[15px] font-bold tracking-[0.16em] text-[var(--text)]">
            CYPHER
          </span>
          {tagline ? (
            <p className="mt-1.5 text-[9.5px] font-medium uppercase tracking-[0.13em] text-[var(--text-3)]">
              Code intelligence
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
