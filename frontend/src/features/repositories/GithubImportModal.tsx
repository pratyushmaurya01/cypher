import { useState } from 'react'
import { GitFork as Github, GitBranch, Loader2 } from 'lucide-react'
import { Button, FieldError, Input, Modal } from '@/components/ui'
import { useGithubImport } from '@/hooks/queries'
import { getErrorMessage } from '@/lib/api'
import type { AnalysisResponse } from '@/types'

export function GithubImportModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean
  onClose: () => void
  onSuccess: (result: AnalysisResponse) => void
}) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const mutation = useGithubImport()

  const close = () => {
    if (mutation.isPending) return
    setUrl('')
    setError('')
    onClose()
  }

  const submit = async () => {
    setError('')
    const value = url.trim()
    if (!/^https?:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git|\/.*)?$/.test(value)) {
      setError('Enter a public GitHub URL, for example https://github.com/owner/repo')
      return
    }
    try {
      const result = await mutation.mutateAsync(value)
      onSuccess(result)
      setUrl('')
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      preventClose={mutation.isPending}
      title="Import from GitHub"
      description="The server downloads the public archive for the main or master branch, then runs the same analysis pipeline."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={close} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={submit}
            loading={mutation.isPending}
            icon={mutation.isPending ? undefined : <Github className="h-3.5 w-3.5" />}
          >
            {mutation.isPending ? 'Downloading & analyzing…' : 'Import & analyze'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="github-url" className="label">
            Public GitHub repository URL
          </label>
          <Input
            id="github-url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !mutation.isPending) void submit()
            }}
            placeholder="https://github.com/owner/repo"
            leadingIcon={<GitBranch className="h-3.5 w-3.5" />}
            disabled={mutation.isPending}
            autoFocus
          />
          <p className="mt-1.5 text-[10.5px] leading-relaxed text-[var(--text-4)]">
            Only public repositories are supported. Private clones and GitHub authentication are not
            implemented by the backend.
          </p>
        </div>

        {mutation.isPending ? (
          <div className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-3">
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[var(--accent)]" />
            <div>
              <p className="text-[11px] font-medium text-[var(--text-2)]">Analysis in progress</p>
              <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-4)]">
                Downloading the repository archive, extracting Python sources and ingesting the
                graph. Keep this window open.
              </p>
            </div>
          </div>
        ) : null}

        <FieldError>{error}</FieldError>
      </div>
    </Modal>
  )
}
