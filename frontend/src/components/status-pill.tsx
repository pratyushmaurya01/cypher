import { Badge } from '@/components/ui'
import { statusTone } from '@/lib/utils'

export function StatusPill({ status, dot = true }: { status: string; dot?: boolean }) {
  const tone = statusTone(status)
  return (
    <Badge tone={tone} dot={dot}>
      {status}
    </Badge>
  )
}
