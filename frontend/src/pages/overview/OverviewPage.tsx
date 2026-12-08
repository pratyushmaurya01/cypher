import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GitBranch, Loader2, UploadCloud } from 'lucide-react'
import { Button, ErrorState, Input, PageSkeleton } from '@/components/ui'
import { useWorkspace } from '@/contexts/WorkspaceContext'
import { useToast } from '@/contexts/ToastContext'
import { useGithubImport, useUploadRepository } from '@/hooks/queries'
import { getErrorMessage } from '@/lib/api'

export function OverviewPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { setSelectedRepositoryId, isLoading, isError, error, refetch } = useWorkspace()

  const githubImport = useGithubImport()
  const uploadRepo = useUploadRepository()

  const [repoUrl, setRepoUrl] = useState('')
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleGithubSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = repoUrl.trim()
    if (!trimmed) return
    try {
      const res = await githubImport.mutateAsync(trimmed)
      setRepoUrl('')
      setSelectedRepositoryId(res.repository_id)
      localStorage.setItem('cypher_active_repo_id', res.repository_id)
      toast({ title: 'Repository imported & analyzed', variant: 'success' })
      navigate('/app/chat')
    } catch (err) {
      toast({
        title: 'Import failed',
        description: getErrorMessage(err),
        variant: 'error',
      })
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadProgress(0)
    try {
      const res = await uploadRepo.mutateAsync({
        file,
        onProgress: (pct) => setUploadProgress(pct),
      })
      setSelectedRepositoryId(res.repository_id)
      localStorage.setItem('cypher_active_repo_id', res.repository_id)
      toast({ title: `${file.name} uploaded & analyzed`, variant: 'success' })
      navigate('/app/chat')
    } catch (err) {
      toast({
        title: 'Upload failed',
        description: getErrorMessage(err),
        variant: 'error',
      })
    } finally {
      setUploadProgress(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  if (isLoading) return <PageSkeleton />

  if (isError) {
    return (
      <ErrorState
        title="Could not load workspace"
        description={error?.message || 'Verify the FastAPI backend is running.'}
        onRetry={refetch}
      />
    )
  }

  const isBusy = githubImport.isPending || uploadRepo.isPending

  return (
    <div className="mx-auto flex min-h-[65vh] max-w-2xl flex-col justify-center">
      <section className="card p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--text)]">
            Upload a Repository
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-2)]">
            Paste a public GitHub URL or upload a Python project ZIP, or select an existing repository from the sidebar.
          </p>
        </div>

        <form onSubmit={handleGithubSubmit} className="space-y-4">
          <div className="relative">
            <GitBranch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-4)]" />
            <Input
              type="url"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/owner/repository"
              className="pl-9"
              disabled={isBusy}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="submit"
              variant="primary"
              disabled={isBusy || !repoUrl.trim()}
            >
              {githubImport.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Importing…
                </>
              ) : (
                'Analyze GitHub URL'
              )}
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".zip"
              onChange={handleFileChange}
              className="hidden"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadRepo.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {uploadProgress !== null ? `${uploadProgress}%` : 'Uploading…'}
                </>
              ) : (
                <>
                  <UploadCloud className="h-4 w-4" />
                  Upload ZIP
                </>
              )}
            </Button>
          </div>
        </form>
      </section>
    </div>
  )
}
