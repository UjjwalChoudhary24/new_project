import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, KeyRound, Mail, Target } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { ApiClientError } from '@/lib/api'
import { getDashboardPathForRole } from '@/lib/roleRouting'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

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

  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [emailVerified, setEmailVerified] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [accountRole, setAccountRole] = useState<'candidate' | 'recruiter'>('candidate')
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [emailServiceUnavailable, setEmailServiceUnavailable] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Redirect already-authenticated sessions directly to their verified role dashboard.
  useEffect(() => {
    if (!isLoading && user && accessToken && !emailVerified) {
      navigate(getDashboardPathForRole(user.account_role), { replace: true })
    }
  }, [isLoading, user, accessToken, emailVerified, navigate])

  // Reset OTP state cleanly when switching between /login and /register.
  useEffect(() => {
    setOtpSent(false)
    setOtpCode('')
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

  const handleRequestLoginOtp = async () => {
    setError(null)
    setInfo(null)
    setEmailServiceUnavailable(false)
    if (!email.trim()) {
      setError('Enter your registered email address first.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/v1/notify/auth/email-otp/request', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      })
      const payload = await res.json()
      if (!res.ok) {
        if (res.status === 503 || payload?.error?.code === 'email_provider_not_configured') {
          setEmailServiceUnavailable(true)
          setError(
            payload?.error?.message ||
              'Email OTP login is unavailable until the email delivery service (Resend) is configured.',
          )
          return
        }
        throw new Error(payload?.error?.message || 'Unable to send OTP right now.')
      }
      setOtpSent(true)
      setResendCooldown(60)
      setInfo(
        payload?.message ||
          'If an eligible account exists, a 6-digit code was sent (expires in 5 minutes).',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRequestRegisterOtp = async () => {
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
      setOtpSent(true)
      setOtpCode('')
      setResendCooldown(res.resend_cooldown_seconds || 60)
      setInfo(res.message || 'A 6-digit verification code has been sent to your email.')
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.status === 503 || err.code === 'email_provider_not_configured')
      ) {
        setEmailServiceUnavailable(true)
      }
      setError(err instanceof Error ? err.message : 'Unable to send verification OTP.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleChangeEmail = () => {
    setOtpSent(false)
    setOtpCode('')
    setResendCooldown(0)
    setInfo(null)
    setError(null)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)

    if (mode === 'login' && loginMethod === 'otp') {
      if (!otpSent) {
        await handleRequestLoginOtp()
        return
      }
      setSubmitting(true)
      try {
        const authenticatedUser = await loginWithEmailOtp(email.trim(), otpCode.trim())
        navigate(getDashboardPathForRole(authenticatedUser.account_role), { replace: true })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid or expired OTP.')
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (mode === 'register') {
      if (!otpSent) {
        await handleRequestRegisterOtp()
        return
      }
      if (otpCode.trim().length !== 6) {
        setError('Please enter the complete 6-digit verification code.')
        return
      }
      setSubmitting(true)
      try {
        const authenticatedUser = await register({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          account_role: accountRole,
          otp_code: otpCode.trim(),
        })
        setEmailVerified(true)
        setInfo('Email verified! Your account is ready — redirecting to your dashboard…')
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
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink">
      <header className="flex h-14 items-center justify-between border-b border-line bg-surface/90 px-3 backdrop-blur-md sm:px-4 md:px-6">
        <Link to="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand text-brand-foreground">
            <Target className="h-4 w-4" />
          </span>
          HireProof AI
        </Link>
        <ThemeToggle />
      </header>

      <main className="mx-auto flex max-w-md flex-col justify-center px-3 py-8 sm:px-4 sm:py-14">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {mode === 'login' ? 'Sign in to HireProof AI' : 'Create your HireProof AI account'}
            </CardTitle>
            <CardDescription>
              {mode === 'login'
                ? 'Sign in securely with your password or an emailed one-time code.'
                : 'Verify your email with a 6-digit OTP to activate your account securely.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {mode === 'login' && (
              <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-lg bg-subtle p-1">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('password')
                    setError(null)
                    setInfo(null)
                    setEmailServiceUnavailable(false)
                  }}
                  className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors ${
                    loginMethod === 'password'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" /> Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('otp')
                    setError(null)
                    setInfo(null)
                    setEmailServiceUnavailable(false)
                  }}
                  className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors ${
                    loginMethod === 'otp'
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" /> Email OTP
                </button>
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="space-y-2 rounded-lg border border-status-err/30 bg-status-errSoft px-3 py-2.5 text-xs text-status-err"
                >
                  <p>{error}</p>
                  {emailServiceUnavailable && mode === 'login' && loginMethod === 'otp' && (
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('password')
                        setEmailServiceUnavailable(false)
                        setError(null)
                      }}
                      className="font-medium underline"
                    >
                      Use Password sign-in instead
                    </button>
                  )}
                  {emailServiceUnavailable && mode === 'register' && (
                    <p className="text-[11px] opacity-90">
                      Account creation requires verified email ownership and cannot be bypassed.
                      Already have a verified account?{' '}
                      <Link to="/login" className="font-medium underline">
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
                  className="flex items-start gap-2 rounded-lg border border-status-ok/30 bg-status-okSoft px-3 py-2 text-xs text-status-ok"
                >
                  {emailVerified && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
                  <span>{info}</span>
                </div>
              )}

              {mode === 'register' && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="full-name" className="text-xs font-medium text-ink">
                      Full name
                    </label>
                    <input
                      id="full-name"
                      type="text"
                      required
                      minLength={2}
                      disabled={emailVerified}
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-base text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60 sm:h-9 sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-ink">Account role</span>
                    <div className="grid grid-cols-2 gap-2">
                      {(['candidate', 'recruiter'] as const).map((role) => (
                        <button
                          key={role}
                          type="button"
                          disabled={emailVerified}
                          onClick={() => setAccountRole(role)}
                          className={`min-h-[42px] rounded-lg border px-3 py-2 text-xs font-medium capitalize transition-colors disabled:opacity-60 sm:min-h-0 ${
                            accountRole === role
                              ? 'border-brand bg-brand-soft text-brand'
                              : 'border-line bg-canvas text-ink-muted hover:text-ink'
                          }`}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="email" className="text-xs font-medium text-ink">
                    Email address
                  </label>
                  {mode === 'register' && emailVerified && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-status-ok">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                    </span>
                  )}
                  {mode === 'register' && otpSent && !emailVerified && (
                    <button
                      type="button"
                      onClick={handleChangeEmail}
                      className="text-[11px] font-medium text-brand hover:underline"
                    >
                      Change Email
                    </button>
                  )}
                </div>
                <input
                  id="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  disabled={mode === 'register' && otpSent}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-base text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60 sm:h-9 sm:text-sm"
                />
              </div>

              {(mode === 'register' || loginMethod === 'password') && (
                <div className="space-y-1.5">
                  <label htmlFor="password" className="text-xs font-medium text-ink">
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    disabled={emailVerified}
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'At least 8 characters' : '••••••••'}
                    className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-base text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60 sm:h-9 sm:text-sm"
                  />
                </div>
              )}

              {((mode === 'login' && loginMethod === 'otp') || mode === 'register') &&
                otpSent &&
                !emailVerified && (
                  <div className="space-y-1.5">
                    <label htmlFor="otp-code" className="text-xs font-medium text-ink">
                      6-digit verification code
                    </label>
                    <input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      minLength={6}
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-center font-mono text-base tracking-[0.4em] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 sm:h-9 sm:text-sm"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                      <span>Code expires in 5 minutes</span>
                      <button
                        type="button"
                        disabled={resendCooldown > 0 || submitting}
                        onClick={() =>
                          void (mode === 'register'
                            ? handleRequestRegisterOtp()
                            : handleRequestLoginOtp())
                        }
                        className="font-medium text-brand hover:underline disabled:opacity-50"
                      >
                        {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                      </button>
                    </div>
                  </div>
                )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={submitting || emailVerified}
              >
                {submitting
                  ? 'Please wait…'
                  : mode === 'register'
                    ? emailVerified
                      ? 'Email Verified'
                      : otpSent
                        ? 'Verify Email'
                        : 'Send Verification OTP'
                    : loginMethod === 'otp'
                      ? otpSent
                        ? 'Verify & Sign In'
                        : 'Send OTP'
                      : 'Sign In'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </form>

            <p className="mt-5 text-center text-xs text-ink-muted">
              {mode === 'login' ? (
                <>
                  New to HireProof AI?{' '}
                  <Link to="/register" className="font-medium text-brand hover:underline">
                    Create an account
                  </Link>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <Link to="/login" className="font-medium text-brand hover:underline">
                    Sign in
                  </Link>
                </>
              )}
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
