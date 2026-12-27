import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCircle2, Mail, Phone } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

type PrefsMap = Record<string, boolean>

const TRANSACTIONAL_KEYS: Array<{ key: string; label: string }> = [
  { key: 'security_alerts', label: 'Security & login alerts' },
  { key: 'account_verification', label: 'OTP & account verification' },
  { key: 'application_updates', label: 'Important application status updates' },
  { key: 'interview_updates', label: 'Interview invitations & schedule updates' },
]

const OPTIONAL_KEYS: Array<{ key: string; label: string }> = [
  { key: 'job_recommendations', label: 'New job recommendations' },
  { key: 'company_updates', label: 'Company updates & verification alerts' },
  { key: 'connection_activity', label: 'Connection requests & messages' },
  { key: 'weekly_digest', label: 'Weekly activity digest' },
  { key: 'career_suggestions', label: 'Career roadmap & skill suggestions' },
]

const MARKETING_KEYS: Array<{ key: string; label: string }> = [
  { key: 'marketing_product_news', label: 'Product news & feature announcements' },
  { key: 'marketing_promotions', label: 'Promotional campaigns & offers' },
  { key: 'marketing_newsletters', label: 'Career newsletters & webinars' },
]

export function NotifySettingsPage() {
  const { accessToken } = useAuth()
  const qc = useQueryClient()
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [contactType, setContactType] = useState<'email' | 'mobile'>('mobile')
  const [contactVal, setContactVal] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [otpSent, setOtpSent] = useState(false)

  const authHeader = { Authorization: `Bearer ${accessToken}` }

  const { data: prefs, isLoading } = useQuery({
    queryKey: ['notify-prefs'],
    queryFn: async (): Promise<PrefsMap> => {
      const res = await apiFetch('/api/v1/notify/preferences', {
        credentials: 'include',
        headers: authHeader,
      })
      if (!res.ok) throw new Error('Unable to load notification preferences.')
      return (await res.json()) as PrefsMap
    },
    enabled: Boolean(accessToken),
  })

  const { data: contacts } = useQuery({
    queryKey: ['notify-contacts'],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/notify/contacts', {
        credentials: 'include',
        headers: authHeader,
      })
      return res.ok
        ? ((await res.json()) as Array<{
            id: string
            contact_type: string
            contact_value: string
            verified_at: string
          }>)
        : []
    },
    enabled: Boolean(accessToken),
  })

  const togglePref = async (key: string, nextVal: boolean) => {
    setMsg(null)
    try {
      const res = await apiFetch('/api/v1/notify/preferences', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({ [key]: nextVal }),
      })
      if (res.ok) {
        await qc.invalidateQueries({ queryKey: ['notify-prefs'] })
        setMsg({ tone: 'ok', text: 'Notification preference saved.' })
      } else {
        setMsg({ tone: 'err', text: 'Could not save notification preference.' })
      }
    } catch {
      setMsg({ tone: 'err', text: 'Network error while saving preference.' })
    }
  }

  const sendLinkOtp = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)
    try {
      const res = await apiFetch('/api/v1/notify/contacts/request-otp', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({ contact_type: contactType, contact_value: contactVal.trim() }),
      })
      const body = await res.json()
      if (!res.ok) {
        setMsg({ tone: 'err', text: body?.error?.message || 'Unable to send OTP.' })
        return
      }
      setOtpSent(true)
      setMsg({ tone: 'ok', text: 'Verification code sent.' })
    } catch {
      setMsg({ tone: 'err', text: 'Network error while sending verification code.' })
    }
  }

  const verifyLinkOtp = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)
    try {
      const res = await apiFetch('/api/v1/notify/contacts/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          contact_type: contactType,
          contact_value: contactVal.trim(),
          code: otpCode.trim(),
        }),
      })
      const body = await res.json()
      if (!res.ok) {
        setMsg({ tone: 'err', text: body?.error?.message || 'OTP verification failed.' })
        return
      }
      setOtpSent(false)
      setOtpCode('')
      setContactVal('')
      await qc.invalidateQueries({ queryKey: ['notify-contacts'] })
      setMsg({ tone: 'ok', text: 'Contact verified and linked to your account.' })
    } catch {
      setMsg({ tone: 'err', text: 'Network error while verifying code.' })
    }
  }

  if (isLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Bell className="h-5 w-5 text-brand" />
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          Notifications &amp; Verified Contacts
        </h1>
      </div>

      {msg && (
        <div
          className={`rounded-lg border px-3.5 py-2 text-xs ${
            msg.tone === 'ok'
              ? 'border-status-ok/30 bg-status-okSoft text-status-ok'
              : 'border-status-err/30 bg-status-errSoft text-status-err'
          }`}
        >
          {msg.text}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Verified Email &amp; Mobile Contacts</CardTitle>
          <CardDescription>
            Link verified contacts for OTP sign-in. Duplicate identities across accounts are blocked.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {contacts && contacts.length > 0 && (
            <div className="space-y-1.5">
              {contacts.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-ink">
                    {c.contact_type === 'email' ? <Mail className="h-3.5 w-3.5 text-brand" /> : <Phone className="h-3.5 w-3.5 text-brand" />}
                    {c.contact_value}
                  </span>
                  <Badge tone="ok"><CheckCircle2 className="h-3 w-3" /> Verified</Badge>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={(e) => void (otpSent ? verifyLinkOtp(e) : sendLinkOtp(e))} className="flex flex-col gap-2 sm:flex-row">
            <select
              value={contactType}
              onChange={(e) => { setContactType(e.target.value as 'email' | 'mobile'); setOtpSent(false) }}
              className="h-9 rounded-lg border border-line bg-canvas px-3"
            >
              <option value="mobile">Mobile (+91 / E.164)</option>
              <option value="email">Email</option>
            </select>
            <input
              required
              value={contactVal}
              onChange={(e) => setContactVal(e.target.value)}
              placeholder={contactType === 'mobile' ? '9876543210 or +919876543210' : 'you@example.com'}
              className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3"
            />
            {otpSent && (
              <input
                required
                minLength={6}
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="6-digit OTP"
                className="h-9 w-32 rounded-lg border border-line bg-canvas px-3"
              />
            )}
            <Button type="submit" size="sm">
              {otpSent ? 'Verify OTP' : 'Send OTP'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {[
        { title: 'Transactional & Security Emails', desc: 'Important account and application notices.', items: TRANSACTIONAL_KEYS },
        { title: 'Optional Activity Emails', desc: 'Customize non-urgent updates and digests.', items: OPTIONAL_KEYS },
        { title: 'Marketing & Promotions (Explicit Opt-In)', desc: 'Disabled by default until you explicitly opt in. You can unsubscribe anytime.', items: MARKETING_KEYS },
      ].map((group) => (
        <Card key={group.title}>
          <CardHeader>
            <CardTitle>{group.title}</CardTitle>
            <CardDescription>{group.desc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {group.items.map((item) => (
              <label key={item.key} className="flex cursor-pointer items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas px-4 py-3">
                <span className="text-ink">{item.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(prefs?.[item.key])}
                  onChange={(e) => void togglePref(item.key, e.target.checked)}
                  className="h-4 w-4 accent-[rgb(var(--accent))]"
                />
              </label>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
