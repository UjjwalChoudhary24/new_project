import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Download, Moon, Sun, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'
import { apiFetch } from '@/lib/api'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  useToast,
} from '@/components/ui'

export function SettingsPage() {
  const { user, accessToken, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const toast = useToast()
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)

  const handleExport = async () => {
    if (!accessToken) return
    const res = await apiFetch('/api/v1/auth/export', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) {
      toast.error('Could not export your data.')
      return
    }
    const blob = new Blob([JSON.stringify(await res.json(), null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'hireproof_my_data.json'
    link.click()
    URL.revokeObjectURL(url)
    toast.success('Data exported as JSON.')
  }

  const handleDeleteAccount = async () => {
    if (!accessToken || confirmText !== 'DELETE') return
    setDeleting(true)
    try {
      const res = await apiFetch('/api/v1/auth/me', {
        method: 'DELETE',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        await logout()
        navigate('/')
      } else {
        toast.error('Could not delete your account.')
      }
    } finally {
      setDeleting(false)
    }
  }

  const notifyHref =
    user?.account_role === 'admin'
      ? '/admin/settings/notifications'
      : user?.account_role === 'recruiter'
        ? '/recruiter/settings/notifications'
        : '/candidate/settings/notifications'

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-[31px] leading-tight text-ink">Settings</h1>
        <p className="max-w-[65ch] text-base text-ink-muted">
          Manage appearance, notifications, privacy exports, and account removal.
        </p>
      </div>

      {/* Account */}
      {user && (
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Signed in as {user.email}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-semibold text-ink">{user.full_name}</span>
            <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[13px] font-semibold capitalize text-brand">
              {user.account_role}
            </span>
          </CardContent>
        </Card>
      )}

      {/* Appearance with visual theme previews */}
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Pick how HireProof AI looks on this device.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => theme === 'dark' && toggleTheme()}
            aria-pressed={theme === 'light'}
            className={`flex items-center gap-3 rounded-clay-md border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 ${
              theme === 'light'
                ? 'border-brand bg-brand-soft/40 shadow-clay-raised'
                : 'border-line bg-canvas/50'
            }`}
          >
            <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-clay-sm border border-[#cfd3eb] bg-[#eceefb] text-[#4438d0]">
              <Sun className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-ink">Light — Porcelain</p>
              <p className="text-[13px] text-ink-muted">Bright canvas, cobalt accents.</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => theme === 'light' && toggleTheme()}
            aria-pressed={theme === 'dark'}
            className={`flex items-center gap-3 rounded-clay-md border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 ${
              theme === 'dark'
                ? 'border-brand bg-brand-soft/40 shadow-clay-raised'
                : 'border-line bg-canvas/50'
            }`}
          >
            <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-clay-sm border border-[#393468] bg-[#17152e] text-[#a79fff]">
              <Moon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-ink">Dark — Indigo Night</p>
              <p className="text-[13px] text-ink-muted">Low-glare clay surfaces.</p>
            </div>
          </button>
        </CardContent>
      </Card>

      {!user ? (
        <EmptyState
          title="Sign in to manage privacy"
          description="Export your data or delete your account once signed in."
          action={
            <Link to="/login">
              <Button size="sm">Sign in</Button>
            </Link>
          }
        />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Notifications</CardTitle>
              <CardDescription>Choose which emails and verification codes you receive.</CardDescription>
            </CardHeader>
            <CardContent>
              <Link to={notifyHref}>
                <Button variant="secondary">
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  Manage notifications &amp; contacts
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Privacy &amp; data export</CardTitle>
              <CardDescription>Download your structured account and profile records as JSON.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="secondary" onClick={() => void handleExport()}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export JSON data
              </Button>
            </CardContent>
          </Card>

          <Card className="border-2 border-status-err/50">
            <CardHeader>
              <CardTitle className="text-status-err">Delete account</CardTitle>
              <CardDescription>
                Permanently removes your account, profile, resumes, reports, sharing grants, and
                uploaded files. This cannot be undone.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
              <Input
                label='Type "DELETE" to confirm'
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                wrapperClassName="sm:w-64"
              />
              <Button
                variant="danger"
                loading={deleting}
                disabled={confirmText !== 'DELETE'}
                onClick={() => void handleDeleteAccount()}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Permanently delete account
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
