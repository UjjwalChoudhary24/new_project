import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Download, Settings, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { apiFetch } from '@/lib/api'

export function SettingsPage() {
  const { user, accessToken, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [confirmText, setConfirmText] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  const handleExport = async () => {
    if (!accessToken) return
    const res = await apiFetch('/api/v1/auth/export', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return
    const blob = new Blob([JSON.stringify(await res.json(), null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'hireproof_my_data.json'
    link.click()
    URL.revokeObjectURL(url)
    setMsg('Personal data exported as JSON.')
  }

  const handleDeleteAccount = async () => {
    if (!accessToken || confirmText !== 'DELETE') return
    const res = await apiFetch('/api/v1/auth/me', {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) {
      await logout()
      navigate('/')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Settings className="h-5 w-5 text-brand" />
        <h1 className="text-xl font-semibold tracking-tight text-ink">Settings &amp; Privacy</h1>
      </div>

      {msg && (
        <div className="rounded-lg border border-status-ok/30 bg-status-okSoft px-3.5 py-2 text-xs text-status-ok">
          {msg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Current theme: {theme}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={toggleTheme}>
            Switch to {theme === 'light' ? 'Dark' : 'Light'} Theme
          </Button>
          {user && (
            <Link
              to={
                user.account_role === 'admin'
                  ? '/admin/settings/notifications'
                  : user.account_role === 'recruiter'
                    ? '/recruiter/settings/notifications'
                    : '/candidate/settings/notifications'
              }
            >
              <Button variant="secondary" size="sm">
                Notifications &amp; Verified Contacts
              </Button>
            </Link>
          )}
        </CardContent>
      </Card>

      {!user ? (
        <Card className="border-dashed">
          <CardContent className="p-6 text-sm text-ink-muted">
            <Link to="/login" className="font-medium text-brand underline">Sign in</Link> to export
            or delete your account data.
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Export Your Data</CardTitle>
              <CardDescription>Download your structured account and profile records as JSON.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="secondary" size="sm" onClick={() => void handleExport()}>
                <Download className="h-3.5 w-3.5" />
                Export JSON Data
              </Button>
            </CardContent>
          </Card>

          <Card className="border-status-err/30">
            <CardHeader>
              <CardTitle className="text-status-err">Danger Zone — Permanent Account Deletion</CardTitle>
              <CardDescription>
                Deletes your account, profile, resumes, reports, grants, and all private uploaded files from disk.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
              <input
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder='Type "DELETE" to confirm'
                className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-xs sm:h-9 sm:w-64"
              />
              <Button
                variant="danger"
                size="sm"
                className="shrink-0"
                disabled={confirmText !== 'DELETE'}
                onClick={() => void handleDeleteAccount()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Permanently Delete Account
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
