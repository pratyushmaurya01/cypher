import { AlertTriangle } from 'lucide-react'
import { Button, Modal } from '@/components/ui'

export function DeleteRepositoryModal({
  open,
  name,
  loading,
  onClose,
  onConfirm,
}: {
  open: boolean
  name: string
  loading: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      preventClose={loading}
      title="Delete repository"
      description="This permanently removes the repository metadata, snapshots and graph projection."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={onConfirm}
            loading={loading}
            icon={loading ? undefined : <AlertTriangle className="h-3.5 w-3.5" />}
          >
            {loading ? 'Deleting…' : 'Delete permanently'}
          </Button>
        </>
      }
    >
      <div className="rounded-lg border border-[var(--danger)]/25 bg-[color-mix(in_srgb,var(--danger)_7%,transparent)] p-3.5">
        <p className="text-xs leading-relaxed text-[var(--text-2)]">
          You are about to delete{' '}
          <span className="font-semibold text-[var(--text)]">{name}</span>. Source snapshots,
          analysis reports and all Neo4j entities for this repository will be removed. This action
          cannot be undone.
        </p>
      </div>
    </Modal>
  )
}
