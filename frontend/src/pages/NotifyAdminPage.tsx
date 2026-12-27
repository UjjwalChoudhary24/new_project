import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, Pause, Play, Plus } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/Dialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

export function NotifyAdminPage() {
  const { accessToken } = useAuth()
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [subject, setSubject] = useState('')
  const [bodyText, setBodyText] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<{ id: string; status: 'active' | 'cancelled' } | null>(null)
  const authHeader = { Authorization: `Bearer ${accessToken}` }

  const { data: overview, isLoading } = useQuery({
    queryKey: ['notify-admin-overview'],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/notify/admin/overview', {
        credentials: 'include',
        headers: authHeader,
      })
      if (!res.ok) throw new Error('Unable to load notification overview.')
      return await res.json()
    },
    enabled: Boolean(accessToken),
  })

  const { data: templates } = useQuery({
    queryKey: ['notify-admin-templates'],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/notify/admin/templates', {
        credentials: 'include',
        headers: authHeader,
      })
      return res.ok ? await res.json() : []
    },
    enabled: Boolean(accessToken),
  })

  const { data: campaigns } = useQuery({
    queryKey: ['notify-admin-campaigns'],
    queryFn: async () => {
      const res = await apiFetch('/api/v1/notify/admin/campaigns', {
        credentials: 'include',
        headers: authHeader,
      })
      return res.ok ? await res.json() : []
    },
    enabled: Boolean(accessToken),
  })

  const createCampaign = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const res = await apiFetch('/api/v1/notify/admin/campaigns', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({ name: name.trim(), subject: subject.trim(), body_text: bodyText.trim(), category: 'marketing' }),
      })
      if (res.ok) {
        setName('')
        setSubject('')
        setBodyText('')
        await qc.invalidateQueries({ queryKey: ['notify-admin-campaigns'] })
        setMsg('Campaign draft created.')
      } else {
        setMsg('Could not create campaign draft.')
      }
    } catch {
      setMsg('Network error while creating campaign draft.')
    }
  }

  const applyCampaignStatus = async (id: string, status: string) => {
    try {
      const res = await apiFetch(`/api/v1/notify/admin/campaigns/${id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({ status }),
      })
      if (!res.ok) {
        setMsg('Could not update campaign status.')
        return
      }
      await qc.invalidateQueries({ queryKey: ['notify-admin-campaigns'] })
      setMsg(`Campaign updated to ${status}.`)
    } catch {
      setMsg('Network error while updating campaign status.')
    }
  }

  const setStatus = async (id: string, status: string) => {
    if (status === 'active' || status === 'cancelled') {
      setPendingAction({ id, status })
      return
    }
    await applyCampaignStatus(id, status)
  }

  const runWorkerNow = async () => {
    try {
      const res = await apiFetch('/api/v1/notify/admin/campaigns/process', {
        method: 'POST',
        credentials: 'include',
        headers: authHeader,
      })
      if (res.ok) {
        const stats = await res.json()
        setMsg(
          stats.skipped_reason
            ? `Campaign worker skipped: ${stats.skipped_reason}`
            : `Processed ${stats.campaigns_processed} campaign(s): ${stats.sent} sent, ${stats.failed} failed, ${stats.suppressed} suppressed.`,
        )
        await qc.invalidateQueries({ queryKey: ['notify-admin-campaigns'] })
        await qc.invalidateQueries({ queryKey: ['notify-admin-overview'] })
      } else {
        setMsg('Could not trigger campaign worker.')
      }
    } catch {
      setMsg('Network error while running campaign worker.')
    }
  }

  if (isLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Mail className="h-5 w-5 text-brand" />
        <h1 className="text-xl font-semibold tracking-tight text-ink">
          Email &amp; Notifications Console
        </h1>
      </div>

      {msg && (
        <div className="rounded-lg border border-status-ok/30 bg-status-okSoft px-3.5 py-2 text-xs text-status-ok">
          {msg}
        </div>
      )}

      {overview && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4 text-xs sm:p-5">
              <p className="text-ink-muted">Email Provider</p>
              <p className="mt-1 font-semibold capitalize text-ink">{overview.email_provider.provider}</p>
              <Badge tone={overview.email_provider.configured ? 'ok' : 'warn'} className="mt-1.5">
                {overview.email_provider.configured ? 'Configured' : 'Key Not Set'}
              </Badge>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-xs sm:p-5">
              <p className="text-ink-muted">SMS Provider</p>
              <p className="mt-1 font-semibold capitalize text-ink">{overview.sms_provider.provider}</p>
              <Badge tone={overview.sms_provider.configured ? 'ok' : 'warn'} className="mt-1.5">
                {overview.sms_provider.configured ? 'Configured' : 'Key Not Set'}
              </Badge>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-xs sm:p-5">
              <p className="text-ink-muted">Sent / Failed</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-ink">
                {overview.delivery_stats.sent} / {overview.delivery_stats.failed}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-xs sm:p-5">
              <p className="text-ink-muted">Opt-Ins / Unsubscribed</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-ink">
                {overview.marketing.opt_in_records} / {overview.marketing.unsubscribed_emails}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Create Promotional / Announcement Campaign</CardTitle>
          <CardDescription>Only delivered to users who explicitly opted in and have not unsubscribed.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void createCampaign(e)} className="space-y-2.5 text-xs">
            <div className="grid gap-2 sm:grid-cols-2">
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Campaign name" className="h-9 rounded-lg border border-line bg-canvas px-3" />
              <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Email subject" className="h-9 rounded-lg border border-line bg-canvas px-3" />
            </div>
            <textarea required minLength={10} rows={3} value={bodyText} onChange={(e) => setBodyText(e.target.value)} placeholder="Plain-text message body…" className="w-full rounded-lg border border-line bg-canvas p-2.5" />
            <Button type="submit" size="sm"><Plus className="h-3.5 w-3.5" /> Create Draft</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Campaigns</CardTitle>
          <Button variant="secondary" size="sm" onClick={() => void runWorkerNow()}>
            <Play className="h-3.5 w-3.5" /> Run Worker Now
          </Button>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {(!campaigns || campaigns.length === 0) && <p className="text-ink-muted">No campaigns created yet.</p>}
          {campaigns?.map((c: { id: string; name: string; subject: string; status: string; sent_count?: number }) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas p-3">
              <div>
                <p className="font-semibold text-ink">{c.name}</p>
                <p className="text-ink-muted">{c.subject} · Sent: {c.sent_count ?? 0}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{c.status}</Badge>
                {c.status !== 'cancelled' && c.status !== 'completed' && (
                  <>
                    {c.status === 'paused' || c.status === 'draft' ? (
                      <Button variant="secondary" size="sm" onClick={() => void setStatus(c.id, 'active')}><Play className="h-3.5 w-3.5" /> Activate</Button>
                    ) : (
                      <Button variant="secondary" size="sm" onClick={() => void setStatus(c.id, 'paused')}><Pause className="h-3.5 w-3.5" /> Pause</Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => void setStatus(c.id, 'cancelled')}>Cancel</Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Reusable Email Templates ({templates?.length ?? 0})</CardTitle></CardHeader>
        <CardContent className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {templates?.map((t: { template_key: string; name: string; category: string }) => (
            <div key={t.template_key} className="rounded-lg border border-line bg-canvas p-3">
              <p className="font-semibold text-ink">{t.name}</p>
              <Badge tone="neutral" className="mt-1">{t.category}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={pendingAction !== null}
        onOpenChange={(open) => !open && setPendingAction(null)}
        title={pendingAction?.status === 'active' ? 'Activate campaign?' : 'Cancel campaign?'}
        description={
          pendingAction?.status === 'active'
            ? 'Only opted-in, non-unsubscribed users will receive emails.'
            : 'Cancelled campaigns cannot be resumed.'
        }
        confirmLabel={pendingAction?.status === 'active' ? 'Activate' : 'Cancel campaign'}
        tone={pendingAction?.status === 'active' ? 'primary' : 'danger'}
        onConfirm={async () => {
          if (pendingAction) await applyCampaignStatus(pendingAction.id, pendingAction.status)
          setPendingAction(null)
        }}
      />
    </div>
  )
}
