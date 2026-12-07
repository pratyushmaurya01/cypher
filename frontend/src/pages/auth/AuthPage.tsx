import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  BrainCircuit,
  Eye,
  EyeOff,
  GitBranch,
  LockKeyhole,
  Mail,
  Network,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react'
import { Brand } from '@/components/brand'
import { Button, FieldError, Input } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'
import { useTheme } from '@/contexts/ThemeContext'
import { getErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'

type Mode = 'login' | 'register'

const bullets = [
  {
    icon: ScanSearch,
    title: 'AST-first static analysis',
    description: 'Symbols, calls, inheritance and routes extracted without executing your code.',
  },
  {
    icon: Network,
    title: 'A real knowledge graph',
    description: 'Modules, classes, functions and relationships persisted in Neo4j.',
  },
  {
    icon: BrainCircuit,
    title: 'Grounded AI answers',
    description: 'Hybrid graph and vector retrieval with validated source citations.',
  },
  {
    icon: ShieldCheck,
    title: 'Tenant-isolated by design',
    description: 'Every repository, graph query and source file is scoped to its owner.',
  },
]

export function AuthPage() {
  const [searchParams] = useSearchParams()
  const [mode, setMode] = useState<Mode>(searchParams.get('mode') === 'register' ? 'register' : 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const { user, login, register } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()

  const from = (location.state as { from?: string } | null)?.from || '/app'

  useEffect(() => {
    document.title = mode === 'login' ? 'Sign in · CYPHER' : 'Create account · CYPHER'
  }, [mode])

  if (user) {
    return <Navigate to="/app" replace />
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (!email.trim()) {
      setError('Enter your email address.')
      return
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    if (mode === 'register' && password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      if (mode === 'register') await register(email.trim().toLowerCase(), password)
      else await login(email.trim().toLowerCase(), password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[var(--bg)]">
      <div className="aurora" aria-hidden="true" />
      <div className="relative grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
        <div className="relative hidden flex-col justify-between overflow-hidden border-r border-[var(--border)] bg-[var(--panel)]/40 p-10 lg:flex xl:p-14">
          <div className="grid-bg absolute inset-0 opacity-60" aria-hidden="true" />
          <div className="relative">
            <Link to="/" className="inline-flex">
              <Brand tagline />
            </Link>
            <div className="mt-16 max-w-lg">
              <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--panel-2)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-2)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] pulse-dot" />
                Code intelligence workspace
              </p>
              <h1 className="text-[2.6rem] font-semibold leading-[1.08] tracking-[-0.035em] text-[var(--text)]">
                Understand your code.
                <br />
                <span className="text-gradient">Visualize everything.</span>
              </h1>
              <p className="mt-5 max-w-md text-sm leading-relaxed text-[var(--text-2)]">
                CYPHER maps your Python codebase into a queryable knowledge graph, then puts
                retrieval-grounded AI and dependency intelligence on top of it.
              </p>
            </div>
          </div>

          <div className="relative mt-12 grid gap-3 sm:grid-cols-2">
            {bullets.map((bullet) => {
              const Icon = bullet.icon
              return (
                <div
                  key={bullet.title}
                  className="rounded-xl border border-[var(--border)] bg-[var(--panel-2)]/70 p-3.5 backdrop-blur"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--panel-3)]">
                      <Icon className="h-3.5 w-3.5 text-[var(--accent)]" />
                    </span>
                    <p className="text-[11px] font-semibold text-[var(--text)]">{bullet.title}</p>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-3)]">
                    {bullet.description}
                  </p>
                </div>
              )
            })}
          </div>

          <div className="relative mt-10 flex items-center gap-4 text-[10px] text-[var(--text-4)]">
            <span className="flex items-center gap-1.5">
              <GitBranch className="h-3 w-3" /> Static analysis
            </span>
            <span className="flex items-center gap-1.5">
              <Network className="h-3 w-3" /> Neo4j graph
            </span>
            <span className="flex items-center gap-1.5">
              <BrainCircuit className="h-3 w-3" /> Hybrid RAG
            </span>
          </div>
        </div>

        <div className="relative flex flex-col">
          <div className="flex items-center justify-between px-5 py-5 sm:px-8">
            <Link to="/" className="lg:hidden">
              <Brand />
            </Link>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-lg border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-2)] transition-colors hover:text-[var(--text)]"
              >
                {theme === 'dark' ? 'Light mode' : 'Dark mode'}
              </button>
              <Link
                to="/"
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Link>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-center px-5 pb-12 pt-4 sm:px-8">
            <div className="w-full max-w-[400px]">
              <div className="mb-7">
                <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--text)]">
                  {mode === 'login' ? 'Welcome back' : 'Create your workspace'}
                </h2>
                <p className="mt-1.5 text-sm text-[var(--text-3)]">
                  {mode === 'login'
                    ? 'Sign in to access your repositories, graphs and reports.'
                    : 'Start analyzing Python codebases in minutes.'}
                </p>
              </div>

              <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel-2)] p-1">
                {(['login', 'register'] as Mode[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setMode(item)
                      setError('')
                    }}
                    className={cn(
                      'rounded-md py-2 text-xs font-semibold transition-colors',
                      mode === item
                        ? 'bg-[var(--panel-3)] text-[var(--text)] shadow-sm'
                        : 'text-[var(--text-3)] hover:text-[var(--text-2)]',
                    )}
                  >
                    {item === 'login' ? 'Sign in' : 'Create account'}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="email" className="label">
                    Email address
                  </label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    leadingIcon={<Mail className="h-3.5 w-3.5" />}
                  />
                </div>
                <div>
                  <label htmlFor="password" className="label">
                    Password
                  </label>
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder={mode === 'login' ? 'Your password' : 'At least 6 characters'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    leadingIcon={<LockKeyhole className="h-3.5 w-3.5" />}
                    trailing={
                      <button
                        type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        className="rounded p-1 text-[var(--text-4)] transition-colors hover:text-[var(--text-2)]"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    }
                  />
                </div>
                {mode === 'register' ? (
                  <div>
                    <label htmlFor="confirm" className="label">
                      Confirm password
                    </label>
                    <Input
                      id="confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Repeat your password"
                      value={confirm}
                      onChange={(event) => setConfirm(event.target.value)}
                      leadingIcon={<LockKeyhole className="h-3.5 w-3.5" />}
                    />
                  </div>
                ) : null}

                <FieldError>{error}</FieldError>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  loading={submitting}
                  icon={submitting ? undefined : <ArrowRight className="h-3.5 w-3.5" />}
                >
                  {submitting
                    ? mode === 'login'
                      ? 'Signing in…'
                      : 'Creating workspace…'
                    : mode === 'login'
                      ? 'Sign in'
                      : 'Create account'}
                </Button>
              </form>

              <p className="mt-5 flex items-start gap-2 text-[11px] leading-relaxed text-[var(--text-4)]">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Authentication is enforced by the CYPHER API with JWT bearer tokens. Your session
                token is stored locally in this browser.
              </p>

              <div className="mt-8 flex items-center justify-center gap-1.5 text-xs text-[var(--text-3)]">
                {mode === 'login' ? (
                  <>
                    New to CYPHER?
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register')
                        setError('')
                      }}
                      className="font-semibold text-[var(--accent)] hover:underline"
                    >
                      Create an account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login')
                        setError('')
                      }}
                      className="font-semibold text-[var(--accent)] hover:underline"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}


