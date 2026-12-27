import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Eye, FileText, Plus, Save, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

interface ResumeSummary {
  id: string
  title: string
  target_role: string | null
  template_key: string
  creation_mode: string
  updated_at: string
}

interface ResumeVersion {
  id: string
  version_number: number
  label: string
  content_json: Record<string, unknown>
}

interface ResumeDetail extends ResumeSummary {
  versions: ResumeVersion[]
}

export function ResumeBuilderPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()

  const [title, setTitle] = useState('')
  const [targetRole, setTargetRole] = useState('')
  const [templateKey, setTemplateKey] = useState<'classic_ats' | 'modern_clean'>('classic_ats')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [previewHtml, setPreviewHtml] = useState<string>('')
  const [editSummary, setEditSummary] = useState<string>('')
  const [editSkills, setEditSkills] = useState<string>('')
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const { data: resumes, isLoading } = useQuery({
    queryKey: ['resumes', user?.id],
    queryFn: async (): Promise<ResumeSummary[]> => {
      const res = await apiFetch('/api/v1/resumes', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load resumes.')
      return (await res.json()) as ResumeSummary[]
    },
    enabled: Boolean(user && accessToken),
  })

  const activeId = selectedId ?? resumes?.[0]?.id ?? null

  const { data: detail } = useQuery({
    queryKey: ['resume-detail', activeId],
    queryFn: async (): Promise<ResumeDetail> => {
      const res = await apiFetch(`/api/v1/resumes/${activeId}`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load resume.')
      const json = (await res.json()) as ResumeDetail
      const latest = json.versions[0]
      if (latest) {
        setEditSummary(String(latest.content_json.summary ?? ''))
        const skillsArr = Array.isArray(latest.content_json.skills)
          ? latest.content_json.skills
          : []
        setEditSkills(skillsArr.map(String).join(', '))
      }
      return json
    },
    enabled: Boolean(user && accessToken && activeId),
  })

  if (authLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  if (!user || !accessToken) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <FileText className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Sign in to build ATS-friendly resumes</h1>
            <p className="text-sm text-ink-muted">
              Generate clean resumes directly from your verified Candidate Profile facts and export text-selectable PDFs.
            </p>
          </div>
          <Link to="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const latestVersion = detail?.versions?.[0]

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    setFeedback(null)
    try {
      const res = await apiFetch('/api/v1/resumes', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          target_role: targetRole.trim() || null,
          template_key: templateKey,
          populate_from_profile: true,
        }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload?.error?.message || 'Unable to create resume.')
      setSelectedId(payload.id)
      setTitle('')
      setTargetRole('')
      await queryClient.invalidateQueries({ queryKey: ['resumes', user.id] })
      setFeedback({ tone: 'ok', text: 'Resume draft created directly from your Candidate Profile.' })
    } catch (err) {
      setFeedback({ tone: 'err', text: err instanceof Error ? err.message : 'Creation failed.' })
    } finally {
      setBusy(false)
    }
  }

  const handleSave = async () => {
    if (!detail || !latestVersion) return
    setBusy(true)
    setFeedback(null)
    try {
      const updatedContent = {
        ...latestVersion.content_json,
        summary: editSummary,
        skills: editSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }
      const res = await apiFetch(`/api/v1/resumes/${detail.id}/versions/${latestVersion.id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ content_json: updatedContent }),
      })
      if (!res.ok) throw new Error('Unable to save edits.')
      await queryClient.invalidateQueries({ queryKey: ['resume-detail', detail.id] })
      setFeedback({ tone: 'ok', text: 'Resume updated. Click Preview to refresh.' })
    } catch (err) {
      setFeedback({ tone: 'err', text: err instanceof Error ? err.message : 'Save failed.' })
    } finally {
      setBusy(false)
    }
  }

  const handlePreview = async () => {
    if (!detail || !latestVersion) return
    const res = await apiFetch(`/api/v1/resumes/${detail.id}/versions/${latestVersion.id}/html`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) setPreviewHtml(await res.text())
  }

  const handleDownloadPdf = async () => {
    if (!detail || !latestVersion) return
    const res = await apiFetch(`/api/v1/resumes/${detail.id}/versions/${latestVersion.id}/pdf`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) {
      setFeedback({ tone: 'err', text: 'PDF export failed. Please try again.' })
      return
    }
    const engine = res.headers.get('x-hireproof-pdf-engine') || 'pdf'
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${detail.title.replace(/\s+/g, '_')}_v${latestVersion.version_number}.pdf`
    link.click()
    URL.revokeObjectURL(url)
    setFeedback({ tone: 'ok', text: `Downloaded PDF (engine: ${engine}).` })
  }

  const handleDelete = async (id: string) => {
    const res = await apiFetch(`/api/v1/resumes/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (res.ok) {
      if (selectedId === id) {
        setSelectedId(null)
        setPreviewHtml('')
      }
      await queryClient.invalidateQueries({ queryKey: ['resumes', user.id] })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">AI Smart Resume Builder</h1>
        <p className="text-sm text-ink-muted">
          Mode A builds a clean, single-column ATS-friendly resume strictly from your Candidate Profile facts — zero invented experience.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-3.5 py-2 text-xs ${
            feedback.tone === 'ok'
              ? 'border-status-ok/30 bg-status-okSoft text-status-ok'
              : 'border-status-err/30 bg-status-errSoft text-status-err'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Create New Resume from Profile</CardTitle>
          <CardDescription>Auto-populates from your saved skills, education, experience, projects, and certifications.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Resume Title (e.g. Backend SWE)" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
            <input value={targetRole} onChange={(e) => setTargetRole(e.target.value)} placeholder="Target Role (optional)" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
            <select value={templateKey} onChange={(e) => setTemplateKey(e.target.value as 'classic_ats' | 'modern_clean')} className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs">
              <option value="classic_ats">Classic ATS (Single-Column)</option>
              <option value="modern_clean">Modern Clean (Accent)</option>
            </select>
            <Button type="submit" size="sm" disabled={busy}>
              <Plus className="h-3.5 w-3.5" />
              Create Resume
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Your Resumes</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {isLoading && <Skeleton className="h-20 w-full rounded-lg" />}
            {resumes && resumes.length === 0 && (
              <p className="text-xs text-ink-muted">No resumes created yet.</p>
            )}
            {resumes?.map((r) => (
              <div
                key={r.id}
                className={`flex items-center justify-between gap-2 rounded-lg border p-3 text-xs ${
                  activeId === r.id ? 'border-brand bg-brand-soft/40' : 'border-line bg-canvas'
                }`}
              >
                <button type="button" onClick={() => setSelectedId(r.id)} className="min-w-0 flex-1 text-left">
                  <p className="truncate font-semibold text-ink">{r.title}</p>
                  <Badge tone="neutral" className="mt-1">{r.template_key}</Badge>
                </button>
                <button type="button" aria-label={`Delete ${r.title}`} onClick={() => void handleDelete(r.id)} className="text-ink-faint hover:text-status-err">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-col items-start justify-between gap-2 space-y-0 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <CardTitle>{detail ? `${detail.title} (${latestVersion?.label ?? 'v1'})` : 'Editor & Preview'}</CardTitle>
              <CardDescription>Edit summary/skills, preview HTML, or export text-selectable A4 PDF.</CardDescription>
            </div>
            {detail && latestVersion && (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => void handleSave()} disabled={busy}>
                  <Save className="h-3.5 w-3.5" />
                  Save
                </Button>
                <Button variant="secondary" size="sm" onClick={() => void handlePreview()}>
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </Button>
                <Button size="sm" onClick={() => void handleDownloadPdf()}>
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {!detail && <p className="text-xs text-ink-muted">Select or create a resume to begin.</p>}
            {detail && latestVersion && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-ink">Professional Summary</label>
                  <textarea rows={3} value={editSummary} onChange={(e) => setEditSummary(e.target.value)} className="w-full rounded-lg border border-line bg-canvas p-2.5 text-xs" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-ink">Skills (comma-separated)</label>
                  <input value={editSkills} onChange={(e) => setEditSkills(e.target.value)} className="h-9 w-full rounded-lg border border-line bg-canvas px-3 text-xs" />
                </div>
                {previewHtml && (
                  <iframe
                    title="Resume ATS Preview"
                    srcDoc={previewHtml}
                    sandbox=""
                    className="h-[360px] w-full rounded-lg border border-line bg-white sm:h-[460px]"
                  />
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
