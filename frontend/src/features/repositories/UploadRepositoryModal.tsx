import { useRef, useState } from 'react'
import { CheckCircle2, FileArchive, UploadCloud, X } from 'lucide-react'
import { Button, FieldError, Input, Modal } from '@/components/ui'
import { Progress } from '@/components/ui/progress'
import { useUploadRepository } from '@/hooks/queries'
import { getErrorMessage } from '@/lib/api'
import { cn, formatBytes } from '@/lib/utils'
import type { AnalysisResponse } from '@/types'

const MAX_BYTES = 50 * 1024 * 1024

export function UploadRepositoryModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean
  onClose: () => void
  onSuccess: (result: AnalysisResponse) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const upload = useUploadRepository()

  const reset = () => {
    setFile(null)
    setName('')
    setError('')
    setProgress(0)
    setDragging(false)
  }

  const close = () => {
    if (upload.isPending) return
    reset()
    onClose()
  }

  const pickFile = (candidate: File | null | undefined) => {
    setError('')
    if (!candidate) return
    if (!candidate.name.toLowerCase().endsWith('.zip')) {
      setError('Choose a .zip archive containing a Python repository.')
      return
    }
    if (candidate.size > MAX_BYTES) {
      setError(`This archive is ${formatBytes(candidate.size)}. The server limit is 50 MB.`)
      return
    }
    setFile(candidate)
    if (!name) {
      setName(candidate.name.replace(/\.zip$/i, ''))
    }
  }

  const submit = async () => {
    setError('')
    if (!file) {
      setError('Select a ZIP archive to analyze.')
      return
    }
    try {
      const result = await upload.mutateAsync({
        file,
        name: name.trim() || undefined,
        onProgress: (value) => setProgress(value),
      })
      onSuccess(result)
      reset()
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const statusLabel =
    progress > 0 && progress < 100 ? `Uploading · ${progress}%` : 'Analyzing repository…'

  return (
    <Modal
      open={open}
      onClose={close}
      preventClose={upload.isPending}
      title="Upload a repository"
      description="Send a ZIP archive containing Python source. CYPHER parses the code; it never executes it."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={close} disabled={upload.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={submit}
            loading={upload.isPending}
            icon={upload.isPending ? undefined : <UploadCloud className="h-3.5 w-3.5" />}
          >
            {upload.isPending ? statusLabel : 'Upload & analyze'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="repo-file" className="label">
            Repository archive
          </label>
          <input
            ref={inputRef}
            id="repo-file"
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(event) => pickFile(event.target.files?.[0])}
          />
          <div
            role="button"
            tabIndex={0}
            onClick={() => !upload.isPending && inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click()
            }}
            onDragOver={(event) => {
              event.preventDefault()
              if (!upload.isPending) setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              if (!upload.isPending) pickFile(event.dataTransfer.files?.[0])
            }}
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-8 text-center transition-colors',
              dragging
                ? 'border-[var(--border-accent)] bg-[var(--accent-glow-soft)]'
                : 'border-[var(--border-strong)] bg-[var(--panel-2)] hover:border-[var(--border-accent)] hover:bg-[var(--panel-3)]',
              upload.isPending && 'pointer-events-none opacity-70',
            )}
          >
            {file ? (
              <>
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--success)]/30 bg-[color-mix(in_srgb,var(--success)_10%,transparent)]">
                  <CheckCircle2 className="h-5 w-5 text-[var(--success)]" />
                </div>
                <p className="max-w-full truncate text-xs font-semibold text-[var(--text)]">
                  {file.name}
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-3)]">
                  {formatBytes(file.size)} · click to choose a different archive
                </p>
              </>
            ) : (
              <>
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--panel)]">
                  <FileArchive className="h-5 w-5 text-[var(--text-3)]" />
                </div>
                <p className="text-xs font-semibold text-[var(--text)]">
                  Drop a .zip archive here
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-3)]">
                  or click to browse · maximum 50 MB
                </p>
              </>
            )}
          </div>
          {file ? (
            <button
              type="button"
              onClick={() => {
                setFile(null)
                setProgress(0)
              }}
              disabled={upload.isPending}
              className="mt-2 inline-flex items-center gap-1 text-[10.5px] text-[var(--text-4)] transition-colors hover:text-[var(--text-2)]"
            >
              <X className="h-3 w-3" /> Remove file
            </button>
          ) : null}
        </div>

        <div>
          <label htmlFor="repo-name" className="label">
            Display name <span className="font-normal text-[var(--text-4)]">(optional)</span>
          </label>
          <Input
            id="repo-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Auto-detected from the archive root"
            disabled={upload.isPending}
          />
          <p className="mt-1.5 text-[10.5px] text-[var(--text-4)]">
            Names are scoped to your account. Uploading a repository with the same name and root
            creates a new immutable snapshot version.
          </p>
        </div>

        {upload.isPending ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-3">
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span className="font-medium text-[var(--text-2)]">{statusLabel}</span>
              <span className="font-mono text-[10px] text-[var(--text-4)]">
                {progress}%
              </span>
            </div>
            <Progress value={progress} showLabel={false} />
            <p className="mt-2 text-[10px] leading-relaxed text-[var(--text-4)]">
              The server is parsing the AST, resolving relationships and writing the graph. Large
              repositories can take a minute.
            </p>
          </div>
        ) : null}

        <FieldError>{error}</FieldError>
      </div>
    </Modal>
  )
}
