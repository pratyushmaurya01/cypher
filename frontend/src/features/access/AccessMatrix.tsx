import { Check, HelpCircle, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AccessAllowed, AccessResponse, AccessRoute } from '@/types/insights'

interface AccessMatrixProps {
  data: AccessResponse
  selectedRouteId: string | null
  roleFilter: string | null
  unknownOnly: boolean
  onSelectRoute: (route: AccessRoute) => void
}

function AccessCell({ state, title }: { state: AccessAllowed; title: string }) {
  if (state === 'yes') {
    return (
      <span
        title={title}
        aria-label="Allowed"
        className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--success)]/15 text-[var(--success)]"
      >
        <Check className="h-3.5 w-3.5" />
      </span>
    )
  }
  if (state === 'no') {
    return (
      <span
        title={title}
        aria-label="Not allowed"
        className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--panel-3)] text-[var(--text-4)]"
      >
        <Minus className="h-3.5 w-3.5" />
      </span>
    )
  }
  return (
    <span
      title={title}
      aria-label="Unknown"
      className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--warning)]/15 text-[var(--warning)]"
    >
      <HelpCircle className="h-3.5 w-3.5" />
    </span>
  )
}

export function AccessMatrix({
  data,
  selectedRouteId,
  roleFilter,
  unknownOnly,
  onSelectRoute,
}: AccessMatrixProps) {
  const visibleRoles = roleFilter
    ? data.roles.filter((r) => r.id === roleFilter)
    : data.roles

  return (
    <div className="flex-1 overflow-auto p-4">
      <table className="w-full border-collapse text-left text-xs">
        <thead className="sticky top-0 z-10 bg-[var(--panel)]">
          <tr className="border-b border-[var(--border)]">
            <th className="py-2.5 pr-4 font-semibold text-[var(--text-3)]">Endpoint</th>
            {visibleRoles.map((r) => (
              <th key={r.id} className="px-3 py-2.5 text-center font-semibold text-[var(--text-2)]">
                {r.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.groups.map((group) => {
            const routes = unknownOnly
              ? group.routes.filter((rt) =>
                  visibleRoles.some((r) => (rt.allowed[r.id] ?? 'unknown') === 'unknown'),
                )
              : group.routes
            if (routes.length === 0) return null

            return (
              <>
                <tr key={`grp:${group.name}`} className="bg-[var(--panel-2)]">
                  <td
                    colSpan={visibleRoles.length + 1}
                    className="px-2 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]"
                  >
                    {group.name}
                  </td>
                </tr>
                {routes.map((rt) => {
                  const active = rt.route_id === selectedRouteId
                  const tip = rt.evidence[0]
                    ? `${rt.evidence[0].detail} (${rt.confidence})`
                    : rt.confidence
                  return (
                    <tr
                      key={rt.route_id}
                      onClick={() => onSelectRoute(rt)}
                      className={cn(
                        'cursor-pointer border-b border-[var(--border)]/60 transition-colors',
                        active ? 'bg-[var(--accent-glow-soft)]' : 'hover:bg-[var(--panel-hover)]',
                      )}
                    >
                      <td className="py-2 pr-4">
                        <span className="mr-2 rounded bg-[var(--panel-3)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-2)]">
                          {rt.method}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text)]">{rt.path}</span>
                      </td>
                      {visibleRoles.map((r) => (
                        <td key={r.id} className="px-3 py-2 text-center">
                          <AccessCell state={rt.allowed[r.id] ?? 'unknown'} title={tip} />
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
