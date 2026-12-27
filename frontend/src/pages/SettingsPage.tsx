import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Download, Monitor, Moon, MoonStar, Sun, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'
import { apiFetch } from '@/lib/api'
import { HeadlineFontPicker } from '@/components/layout/HeadlineFontPicker'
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
  const { theme, preference, setPreference } = useTheme()
  const navigate = useNavigate()
  const toast = useToast()
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [exporting, setExporting] = useState(false)

  const handleExport = async () => {
    if (!accessToken) return
    setExporting(true)
    try {
      const res = await apiFetch('/api/v1/auth/export', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) {
        toast.error('Could not export your data.')
        return
      }
      const blob = new Blob([JSON.stringify(await res.json(), null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'opportunex_my_data.json'
      link.click()
      URL.revokeObjectURL(url)
      toast.success('Data exported as JSON.')
    } catch {
      toast.error('Network error while exporting data.')
    } finally {
      setExporting(false)
    }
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
    } catch {
      toast.error('Network error while deleting your account.')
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

  const themeOptions = [
    {
      id: 'light' as const,
      label: 'Light',
      desc: 'Morning sky',
      icon: Sun,
      swatch: 'border-[#6c7a92] bg-[#e4f1fb] text-[#1f2440]',
    },
    {
      id: 'dark' as const,
      label: 'Dark',
      desc: 'Midnight slate',
      icon: Moon,
      swatch: 'border-[#38bdf8] bg-[#0f172a] text-[#38bdf8]',
    },
    {
      id: 'night' as const,
      label: 'Night',
      desc: 'Obsidian warm',
      icon: MoonStar,
      swatch: 'border-[#f5b971] bg-[#080a0f] text-[#f5b971]',
    },
    {
      id: 'system' as const,
      label: 'System',
      desc: 'Match device',
      icon: Monitor,
      swatch: 'border-edge bg-surface text-ink',
    },
  ]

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

      {/* Appearance with light, dark, night, and system previews */}
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>
            Choose how OpportuneX looks on this device. Active: <span className="capitalize font-bold text-ink">{theme}</span>.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {themeOptions.map((opt) => {
            const Icon = opt.icon
            const active = preference === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreference(opt.id)}
                aria-pressed={active}
                className={`flex items-center gap-3 rounded-clay-md border p-4 text-left transition-all ${
                  active
                    ? 'border-ink bg-clay-lavender text-clay-ink shadow-clay-raised'
                    : 'border-line bg-canvas/55 text-ink hover:bg-subtle'
                }`}
              >
                <span
                  className={`flex h-11 w-12 shrink-0 items-center justify-center rounded-clay-sm border ${opt.swatch}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-extrabold">{opt.label}</p>
                  <p className="truncate text-[13px] opacity-80">{opt.desc}</p>
                </div>
              </button>
            )
          })}
        </CardContent>
      </Card>

      {/* Headline font picker */}
      <Card>
        <CardHeader>
          <CardTitle>Headline font</CardTitle>
          <CardDescription>
            Choose the typeface used for page titles, greetings, and scores.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <HeadlineFontPicker className="justify-start" />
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
              <Button
                variant="secondary"
                loading={exporting}
                onClick={() => void handleExport()}
              >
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
