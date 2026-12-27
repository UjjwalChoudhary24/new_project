import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Mail,
  Target,
  UserCircle,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { ApiClientError } from '@/lib/api'
import { authApi } from '@/lib/authApi'
import { getDashboardPathForRole } from '@/lib/roleRouting'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  SkillPiece,
  Stepper,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'

function SixDigitCodeInput({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (next: string) => void
  disabled?: boolean
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([])
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '')

  const updateAt = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '')
    if (!clean) {
      const next = [...digits]
      next[index] = ''
      onChange(next.join(''))
      return
    }
    const next = [...digits]
    let cursor = index
    for (const ch of clean) {
      if (cursor >= 6) break
      next[cursor] = ch
      cursor++
    }
    onChange(next.join(''))
    if (cursor < 6) refs.current[cursor]?.focus()
    else refs.current[5]?.focus()
  }

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    e.preventDefault()
    onChange(pasted)
    refs.current[Math.min(pasted.length, 5)]?.focus()
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor="email-code-0" className="text-[13px] font-semibold text-ink">
        6-digit email code
      </label>
      <div className="grid grid-cols-6 gap-2" role="group" aria-label="6-digit email code">
        {digits.map((d, i) => (
          <input
            key={i}
            id={`email-code-${i}`}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="text"
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            aria-label={`Digit ${i + 1} of 6`}
            maxLength={6}
            disabled={disabled}
            value={d}
            onPaste={handlePaste}
            onChange={(e) => updateAt(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !digits[i] && i > 0) {
                refs.current[i - 1]?.focus()
              }
            }}
            className="h-12 w-full rounded-clay-sm border border-line bg-canvas/70 text-center font-display text-xl text-ink shadow-clay-pressed focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 disabled:opacity-55"
          />
        ))}
      </div>
    </div>
  )
}

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const {
    user,
    accessToken,
    isLoading,
    login,
    loginWithEmailOtp,
    requestRegistrationOtp,
    register,
  } = useAuth()
  const navigate = useNavigate()

  const [loginMethod, setLoginMethod] = useState<'password' | 'code'>('password')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [emailVerified, setEmailVerified] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [accountRole, setAccountRole] = useState<'candidate' | 'recruiter'>('candidate')
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [emailServiceUnavailable, setEmailServiceUnavailable] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isLoading && user && accessToken && !emailVerified) {
      navigate(getDashboardPathForRole(user.account_role), { replace: true })
    }
  }, [isLoading, user, accessToken, emailVerified, navigate])

  useEffect(() => {
    setCodeSent(false)
    setCode('')
    setEmailVerified(false)
    setResendCooldown(0)
    setInfo(null)
    setError(null)
    setEmailServiceUnavailable(false)
  }, [mode])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setTimeout(() => setResendCooldown((c) => c - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendCooldown])

  const handleRequestLoginCode = async () => {
    setError(null)
    setInfo(null)
    setEmailServiceUnavailable(false)
    if (!email.trim()) {
      setError('Enter your registered email address first.')
      return
    }
    setSubmitting(true)
    try {
      const payload = await authApi.requestLoginEmailOtp(email.trim())
      setCodeSent(true)
      setResendCooldown(60)
      setInfo(
        payload?.message ||
          'If an eligible account exists, a 6-digit email code was sent (expires in 5 minutes).',
      )
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.status === 503 || err.code === 'email_provider_not_configured')
      ) {
        setEmailServiceUnavailable(true)
        setError(
          err.message ||
            'Email code sign-in is unavailable until the email service is configured.',
        )
        return
      }
      setError(err instanceof Error ? err.message : 'Unable to send email code.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRequestRegisterCode = async () => {
    setError(null)
    setInfo(null)
    setEmailServiceUnavailable(false)
    if (fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).')
      return
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    setSubmitting(true)
    try {
      const res = await requestRegistrationOtp(email.trim())
      setCodeSent(true)
      setCode('')
      setResendCooldown(res.resend_cooldown_seconds || 60)
      setInfo(res.message || 'A 6-digit email code has been sent to your inbox.')
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.status === 503 || err.code === 'email_provider_not_configured')
      ) {
        setEmailServiceUnavailable(true)
      }
      setError(err instanceof Error ? err.message : 'Unable to send email code.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleChangeEmail = () => {
    setCodeSent(false)
    setCode('')
    setResendCooldown(0)
    setInfo(null)
    setError(null)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)

    if (mode === 'login' && loginMethod === 'code') {
      if (!codeSent) {
        await handleRequestLoginCode()
        return
      }
      setSubmitting(true)
      try {
        const authenticatedUser = await loginWithEmailOtp(email.trim(), code.trim())
        navigate(getDashboardPathForRole(authenticatedUser.account_role), { replace: true })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid or expired email code.')
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (mode === 'register') {
      if (!codeSent) {
        await handleRequestRegisterCode()
        return
      }
      if (code.trim().length !== 6) {
        setError('Please enter the complete 6-digit email code.')
        return
      }
      setSubmitting(true)
      try {
        const authenticatedUser = await register({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          account_role: accountRole,
          otp_code: code.trim(),
        })
        setEmailVerified(true)
        setInfo('Email verified! Redirecting to your workspace…')
        window.setTimeout(() => {
          navigate(getDashboardPathForRole(authenticatedUser.account_role), { replace: true })
        }, 450)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Verification failed. Please try again.')
      } finally {
        setSubmitting(false)
      }
      return
    }

    setSubmitting(true)
    try {
      const authenticatedUser = await login(email.trim(), password)
      navigate(getDashboardPathForRole(authenticatedUser.account_role), { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const registerStep = emailVerified ? 2 : codeSent ? 1 : 0
  const passwordOk = password.length >= 8

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink">
      <header className="flex h-16 items-center justify-between border-b border-line/70 bg-surface/90 px-4 backdrop-blur-md md:px-6">
        <Link to="/" className="flex items-center gap-2.5 text-base font-bold tracking-tight">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-clay-sm bg-brand text-brand-foreground shadow-clay-raised">
            <Target className="h-4 w-4" aria-hidden="true" />
          </span>
          HireProof AI
        </Link>
        <ThemeToggle />
      </header>

      <main className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-8 sm:py-14 lg:grid-cols-12">
        {/* Form column */}
        <div className="lg:col-span-7">
          <Card variant="hero">
            <CardHeader>
              <CardTitle className="font-display text-[28px] leading-tight sm:text-[31px]">
                {mode === 'login' ? 'Sign in to HireProof AI' : 'Create your account'}
              </CardTitle>
              <CardDescription className="text-sm">
                {mode === 'login'
                  ? 'Use your password or a 6-digit email code.'
                  : 'Verify your email address to activate your workspace.'}
              </CardDescription>
              {mode === 'register' && (
                <Stepper
                  className="pt-3"
                  currentStep={registerStep}
                  steps={[
                    { label: 'Details' },
                    { label: 'Email code' },
                    { label: 'Done' },
                  ]}
                />
              )}
            </CardHeader>

            <CardContent>
              {mode === 'login' && (
                <Tabs
                  value={loginMethod}
                  onValueChange={(v) => {
                    setLoginMethod(v as 'password' | 'code')
                    setError(null)
                    setInfo(null)
                    setEmailServiceUnavailable(false)
                  }}
                  className="mb-5"
                >
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="password">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      Password
                    </TabsTrigger>
                    <TabsTrigger value="code">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      Email code
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {error && (
                  <div
                    role="alert"
                    className="space-y-2 rounded-clay-sm border border-status-err/40 bg-status-errSoft px-3.5 py-3 text-[13px] font-medium text-status-err"
                  >
                    <p>{error}</p>
                    {emailServiceUnavailable && mode === 'login' && loginMethod === 'code' && (
                      <button
                        type="button"
                        onClick={() => {
                          setLoginMethod('password')
                          setEmailServiceUnavailable(false)
                          setError(null)
                        }}
                        className="font-semibold underline"
                      >
                        Use password sign-in instead
                      </button>
                    )}
                    {emailServiceUnavailable && mode === 'register' && (
                      <p>
                        Account creation requires verified email ownership and cannot be bypassed.
                        Already have an account?{' '}
                        <Link to="/login" className="font-semibold underline">
                          Sign in here
                        </Link>
                        .
                      </p>
                    )}
                  </div>
                )}

                {info && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-clay-sm border border-status-ok/40 bg-status-okSoft px-3.5 py-3 text-[13px] font-medium text-status-ok"
                  >
                    {emailVerified && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
                    <span>{info}</span>
                  </div>
                )}

                {mode === 'register' && (
                  <>
                    <Input
                      id="full-name"
                      label="Full name"
                      type="text"
                      required
                      minLength={2}
                      disabled={emailVerified}
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                    />

                    <div className="space-y-1.5">
                      <span className="text-[13px] font-semibold text-ink">Choose your role</span>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={emailVerified}
                          onClick={() => setAccountRole('candidate')}
                          aria-pressed={accountRole === 'candidate'}
                          className={`flex min-h-[76px] flex-col items-start gap-1 rounded-clay-sm border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 disabled:opacity-60 ${
                            accountRole === 'candidate'
                              ? 'border-brand bg-brand-soft shadow-clay-raised'
                              : 'border-line bg-canvas/60 hover:border-brand/40'
                          }`}
                        >
                          <span className="flex items-center gap-2 text-sm font-bold text-ink">
                            <UserCircle className="h-4 w-4 text-brand" aria-hidden="true" />
                            Candidate
                          </span>
                          <span className="text-[13px] text-ink-muted">
                            Prove skills, tailor resumes, and track applications.
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={emailVerified}
                          onClick={() => setAccountRole('recruiter')}
                          aria-pressed={accountRole === 'recruiter'}
                          className={`flex min-h-[76px] flex-col items-start gap-1 rounded-clay-sm border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 disabled:opacity-60 ${
                            accountRole === 'recruiter'
                              ? 'border-brand bg-brand-soft shadow-clay-raised'
                              : 'border-line bg-canvas/60 hover:border-brand/40'
                          }`}
                        >
                          <span className="flex items-center gap-2 text-sm font-bold text-ink">
                            <Briefcase className="h-4 w-4 text-status-ok" aria-hidden="true" />
                            Recruiter
                          </span>
                          <span className="text-[13px] text-ink-muted">
                            Post roles and review shared skill evidence.
                          </span>
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="email" className="text-[13px] font-semibold text-ink">
                      Email address
                    </label>
                    {mode === 'register' && emailVerified && (
                      <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-status-ok">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Verified
                      </span>
                    )}
                    {mode === 'register' && codeSent && !emailVerified && (
                      <button
                        type="button"
                        onClick={handleChangeEmail}
                        className="text-[13px] font-semibold text-brand hover:underline"
                      >
                        Change email
                      </button>
                    )}
                  </div>
                  <Input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    required
                    disabled={mode === 'register' && codeSent}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>

                {(mode === 'register' || loginMethod === 'password') && (
                  <div className="space-y-1.5">
                    <div className="relative">
                      <Input
                        id="password"
                        label="Password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        required
                        disabled={emailVerified}
                        minLength={mode === 'register' ? 8 : 1}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter password'}
                        className="pr-12"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-[31px] flex h-10 w-10 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-subtle hover:text-ink"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {mode === 'register' && password.length > 0 && (
                      <p
                        className={`text-[13px] font-medium ${
                          passwordOk ? 'text-status-ok' : 'text-ink-muted'
                        }`}
                      >
                        {passwordOk
                          ? 'Password length looks good (8+ characters).'
                          : `${8 - password.length} more character${8 - password.length === 1 ? '' : 's'} needed.`}
                      </p>
                    )}
                  </div>
                )}

                {((mode === 'login' && loginMethod === 'code') || mode === 'register') &&
                  codeSent &&
                  !emailVerified && (
                    <div className="space-y-2">
                      <SixDigitCodeInput value={code} onChange={setCode} />
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-muted">
                        <span>Expires in 5 minutes</span>
                        <button
                          type="button"
                          disabled={resendCooldown > 0 || submitting}
                          onClick={() =>
                            void (mode === 'register'
                              ? handleRequestRegisterCode()
                              : handleRequestLoginCode())
                          }
                          className="font-semibold text-brand hover:underline disabled:opacity-50"
                        >
                          {resendCooldown > 0
                            ? `Resend in ${resendCooldown}s`
                            : 'Resend email code'}
                        </button>
                      </div>
                    </div>
                  )}

                <Button
                  type="submit"
                  size="lg"
                  loading={submitting}
                  disabled={emailVerified}
                  className="w-full"
                >
                  {mode === 'register'
                    ? emailVerified
                      ? 'Email verified'
                      : codeSent
                        ? 'Verify email'
                        : 'Send email code'
                    : loginMethod === 'code'
                      ? codeSent
                        ? 'Verify & sign in'
                        : 'Send email code'
                      : 'Sign in'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </form>

              <p className="mt-5 text-center text-[13px] text-ink-muted">
                {mode === 'login' ? (
                  <>
                    New to HireProof AI?{' '}
                    <Link to="/register" className="font-semibold text-brand hover:underline">
                      Create free account
                    </Link>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <Link to="/login" className="font-semibold text-brand hover:underline">
                      Sign in
                    </Link>
                  </>
                )}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Visual clay resume column (hidden on mobile) */}
        <div className="hidden lg:col-span-5 lg:block" aria-hidden="true">
          <div className="rounded-clay-lg border border-line/60 bg-surface p-6 shadow-clay-raised">
            <div className="flex items-center gap-3 border-b border-line pb-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-clay-sm bg-brand-soft text-brand shadow-clay-soft">
                <FileText className="h-5 w-5" />
              </span>
              <div>
                <p className="text-base font-bold text-ink">Evidence-first profile</p>
                <p className="text-[13px] text-ink-muted">From raw clay to proven skill</p>
              </div>
            </div>
            <div className="mt-5 space-y-3">
              <div className="flex flex-wrap gap-2">
                <SkillPiece name="Python" state="verified" />
                <SkillPiece name="FastAPI" state="verified" />
                <SkillPiece name="SQL" state="claimed" />
                <SkillPiece name="Docker" state="missing" />
              </div>
              <p className="pt-2 text-sm leading-relaxed text-ink-muted">
                Your documents stay private. Recruiter access only works through time-bound
                sharing grants that you control.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
