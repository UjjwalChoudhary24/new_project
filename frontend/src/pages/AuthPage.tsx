import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Mail,
  Moon,
  MoonStar,
  Sun,
  UserCircle,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { getNextTheme, useTheme } from '@/context/ThemeContext'
import { ApiClientError } from '@/lib/api'
import { authApi } from '@/lib/authApi'
import { getDashboardPathForRole } from '@/lib/roleRouting'
import {
  Buddy,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Hills,
  Input,
  StepStone,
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
      <label htmlFor="email-code-0" className="text-[13px] font-bold text-ink">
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
            className="h-12 w-full rounded-clay-sm border border-edge bg-surface text-center font-display text-xl text-ink shadow-clay-pressed disabled:opacity-55"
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
  const { theme, toggleTheme } = useTheme()
  const nextTheme = getNextTheme(theme)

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
          err.message || 'Email code sign-in is unavailable until the email service is configured.',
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
        setInfo('Email verified! Taking you to your path…')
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

  const passwordOk = password.length >= 8

  return (
    <div className="min-h-[100dvh] bg-transparent text-ink">
      {/* Zero top header bar — brand, home, theme toggle & auth switch sit in bottom capsule */}
      <main className="mx-auto grid max-w-5xl items-center gap-8 px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pt-8 sm:gap-10 sm:px-6 sm:pt-14 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card variant="hero">
            <CardHeader>
              <CardTitle className="font-display text-[clamp(28px,4vw,34px)] leading-tight">
                {mode === 'login' ? 'Sign in to OpportuneX' : 'Create your account'}
              </CardTitle>
              <CardDescription>
                {mode === 'login'
                  ? 'Use your password or a 6-digit email code.'
                  : 'Verify your email address to begin your path.'}
              </CardDescription>
              {mode === 'register' && (
                <div className="flex flex-wrap items-center gap-2 pt-3" aria-label="Registration steps">
                  <StepStone
                    compact
                    label="Details"
                    state={codeSent || emailVerified ? 'done' : 'now'}
                  />
                  <StepStone
                    compact
                    label="Email code"
                    state={emailVerified ? 'done' : codeSent ? 'now' : 'ahead'}
                  />
                  <StepStone
                    compact
                    label="Done"
                    state={emailVerified ? 'done' : 'ahead'}
                  />
                </div>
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
                    className="space-y-2 rounded-clay-sm border border-status-err/50 bg-status-errSoft px-4 py-3 text-[14px] font-bold text-status-err"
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
                        className="underline"
                      >
                        Use password sign-in instead
                      </button>
                    )}
                    {emailServiceUnavailable && mode === 'register' && (
                      <p className="font-medium">
                        Account creation requires verified email ownership and cannot be bypassed.
                        Already have an account?{' '}
                        <Link to="/login" className="font-bold underline">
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
                    className="flex items-start gap-2 rounded-clay-sm border border-status-ok/40 bg-status-okSoft px-4 py-3 text-[14px] font-bold text-status-ok"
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
                      <span className="text-[13px] font-bold text-ink">Choose your role</span>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={emailVerified}
                          onClick={() => setAccountRole('candidate')}
                          aria-pressed={accountRole === 'candidate'}
                          className={`flex min-h-[78px] flex-col items-start gap-1 rounded-clay-sm p-4 text-left transition-all disabled:opacity-60 ${
                            accountRole === 'candidate'
                              ? 'bg-clay-lavender text-clay-ink shadow-clay-raised'
                              : 'border border-edge bg-surface text-ink hover:bg-subtle'
                          }`}
                        >
                          <span className="flex items-center gap-2 text-[15px] font-extrabold">
                            <UserCircle className="h-4 w-4" aria-hidden="true" />
                            Candidate
                          </span>
                          <span className="text-[13px] opacity-85">
                            Prove skills, tailor resumes, track jobs.
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={emailVerified}
                          onClick={() => setAccountRole('recruiter')}
                          aria-pressed={accountRole === 'recruiter'}
                          className={`flex min-h-[78px] flex-col items-start gap-1 rounded-clay-sm p-4 text-left transition-all disabled:opacity-60 ${
                            accountRole === 'recruiter'
                              ? 'bg-clay-lavender text-clay-ink shadow-clay-raised'
                              : 'border border-edge bg-surface text-ink hover:bg-subtle'
                          }`}
                        >
                          <span className="flex items-center gap-2 text-[15px] font-extrabold">
                            <Briefcase className="h-4 w-4" aria-hidden="true" />
                            Recruiter
                          </span>
                          <span className="text-[13px] opacity-85">
                            Post roles and review shared evidence.
                          </span>
                        </button>
                      </div>
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="email" className="text-[13px] font-bold text-ink">
                      Email address
                    </label>
                    {mode === 'register' && emailVerified && (
                      <span className="inline-flex items-center gap-1 text-[13px] font-bold text-status-ok">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Verified
                      </span>
                    )}
                    {mode === 'register' && codeSent && !emailVerified && (
                      <button
                        type="button"
                        onClick={handleChangeEmail}
                        className="text-[13px] font-bold text-brand hover:underline"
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
                        className="absolute right-1.5 top-[28px] flex h-10 w-10 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-subtle hover:text-ink"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {mode === 'register' && password.length > 0 && (
                      <p className={`text-[13px] font-bold ${passwordOk ? 'text-status-ok' : 'text-ink-muted'}`}>
                        {passwordOk
                          ? 'Length looks good (8+ characters).'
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
                          className="font-bold text-brand hover:underline disabled:opacity-50"
                        >
                          {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend email code'}
                        </button>
                      </div>
                    </div>
                  )}

                <Button type="submit" size="lg" loading={submitting} disabled={emailVerified} className="w-full">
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

              <p className="mt-5 text-center text-[14px] text-ink-muted">
                {mode === 'login' ? (
                  <>
                    New to OpportuneX?{' '}
                    <Link to="/register" className="font-bold text-brand hover:underline">
                      Create free account
                    </Link>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <Link to="/login" className="font-bold text-brand hover:underline">
                      Sign in
                    </Link>
                  </>
                )}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Desktop hill scene with friendly buddy (hidden on phones) */}
        <div className="hidden lg:col-span-5 lg:block" aria-hidden="true">
          <div className="overflow-hidden rounded-clay-lg bg-surface shadow-clay-soft">
            <div className="flex flex-col items-center gap-4 px-8 pt-10 text-center">
              <img
                src="/opportunex-logo.png"
                alt="OpportuneX logo"
                className="h-28 w-28 rounded-clay-md bg-[#F9F3F1] object-contain shadow-clay-soft"
                width={112}
                height={112}
              />
              <Buddy face={emailVerified ? 'happy' : 'hello'} size="sm" />
              <p className="font-display text-[25px] leading-tight text-ink">
                One small step today
              </p>
              <p className="max-w-[30ch] text-[15px] text-ink-muted">
                Your files stay private and you decide who sees your proof.
              </p>
            </div>
            <Hills className="mt-6 h-20" />
          </div>
        </div>
      </main>

      {/* Bottom floating mini capsule for Auth pages */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2">
        <nav
          aria-label="Auth navigation"
          className="capsule-surface pointer-events-auto flex items-center gap-1 rounded-pill border border-line/80 bg-surface p-1.5 dark:border-white/[0.12]"
        >
          <Link
            to="/"
            aria-label="OpportuneX home"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center overflow-hidden rounded-pill bg-[#F9F3F1] shadow-clay-raised transition-transform hover:-translate-y-0.5 active:scale-95"
          >
            <img
              src="/opportunex-mark.png"
              alt="OpportuneX"
              className="h-full w-full object-cover"
              width={42}
              height={42}
            />
          </Link>
          <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-line/85" />
          <Link
            to="/"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-pill px-3 text-[13px] font-extrabold text-ink-muted hover:bg-subtle hover:text-ink"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Home</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${nextTheme} mode`}
            title={`Current: ${theme} · Switch to ${nextTheme} mode`}
            className="flex h-[42px] w-[42px] items-center justify-center rounded-pill text-ink-muted hover:bg-subtle hover:text-ink"
          >
            {theme === 'light' && <Moon className="h-4 w-4" />}
            {theme === 'dark' && <MoonStar className="h-4 w-4" />}
            {theme === 'night' && <Sun className="h-4 w-4" />}
          </button>
          <Link
            to={mode === 'login' ? '/register' : '/login'}
            className="inline-flex min-h-[42px] items-center rounded-pill bg-clay-lavender px-4 text-[13px] font-extrabold text-clay-ink shadow-clay-raised hover:-translate-y-0.5 active:scale-95"
          >
            {mode === 'login' ? 'Create account' : 'Sign in'}
          </Link>
        </nav>
      </div>
    </div>
  )
}
