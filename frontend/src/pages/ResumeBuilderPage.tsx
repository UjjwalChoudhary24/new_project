import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Eye, Plus, Save, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { apiFetch } from '@/lib/api'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '@/components/ui'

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
  const toast = useToast()

  const [title, setTitle] = useState('')
  const [targetRole, setTargetRole] = useState('')
  const [templateKey, setTemplateKey] = useState<'classic_ats' | 'modern_clean'>('classic_ats')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [previewHtml, setPreviewHtml] = useState<string>('')
  const [editSummary, setEditSummary] = useState<string>('')
  const [editSkills, setEditSkills] = useState<string>('')
  const [savedSnapshot, setSavedSnapshot] = useState<string>('')
  const [deleteTarget, setDeleteTarget] = useState<ResumeSummary | null>(null)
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
      return (await res.json()) as ResumeDetail
    },
    enabled: Boolean(user && accessToken && activeId),
  })

  const latestVersion = detail?.versions?.[0]

  // Keep editor fields synced with the currently selected resume even when React Query serves cache
  useEffect(() => {
    if (!detail || !latestVersion) return
    const sum = String(latestVersion.content_json.summary ?? '')
    const skillsArr = Array.isArray(latestVersion.content_json.skills)
      ? latestVersion.content_json.skills
      : []
    const sk = skillsArr.map(String).join(', ')
    setEditSummary(sum)
    setEditSkills(sk)
    setSavedSnapshot(`${sum}||${sk}`)
    setPreviewHtml('')
  }, [detail?.id, latestVersion?.id])

  if (authLoading) return <Skeleton className="h-44 w-full rounded-clay-md" />

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in to build your resume"
        description="Create single-column, ATS-ready resumes grounded directly in your profile facts."
        action={
          <Link to="/login">
            <Button size="sm">Sign in</Button>
          </Link>
        }
      />
    )
  }

  const isDirty = `${editSummary}||${editSkills}` !== savedSnapshot

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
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
      toast.success('Resume draft created from your profile.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Creation failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleSave = async () => {
    if (!detail || !latestVersion) return
    setBusy(true)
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
      setSavedSnapshot(`${editSummary}||${editSkills}`)
      await queryClient.invalidateQueries({ queryKey: ['resume-detail', detail.id] })
      toast.success('Resume saved.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed.')
    } finally {
      setBusy(false)
    }
  }

  const handlePreview = async () => {
    if (!detail || !latestVersion) return
    try {
      const res = await apiFetch(`/api/v1/resumes/${detail.id}/versions/${latestVersion.id}/html`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        setPreviewHtml(await res.text())
        toast.info('Preview refreshed.')
      } else {
        toast.error('Could not load preview.')
      }
    } catch {
      toast.error('Network error while loading preview.')
    }
  }

  const handleDownloadPdf = async () => {
    if (!detail || !latestVersion) return
    try {
      const res = await apiFetch(`/api/v1/resumes/${detail.id}/versions/${latestVersion.id}/pdf`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) {
        toast.error('PDF export failed. Please try again.')
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${detail.title.replace(/\s+/g, '_')}_v${latestVersion.version_number}.pdf`
      link.click()
      URL.revokeObjectURL(url)
      toast.success('PDF downloaded.')
    } catch {
      toast.error('Network error while downloading PDF.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setBusy(true)
    try {
      const res = await apiFetch(`/api/v1/resumes/${deleteTarget.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        if (selectedId === deleteTarget.id) {
          setSelectedId(null)
          setPreviewHtml('')
        }
        await queryClient.invalidateQueries({ queryKey: ['resumes', user.id] })
        toast.success('Resume deleted.')
      } else {
        toast.error('Could not delete resume.')
      }
    } catch {
      toast.error('Network error while deleting resume.')
    } finally {
      setBusy(false)
      setDeleteTarget(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-[31px] leading-tight text-ink">Resume builder</h1>
        <p className="max-w-[65ch] text-base text-ink-muted">
          Build a clean, single-column resume directly from facts saved in your profile — no
          invented experience.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New resume from profile</CardTitle>
          <CardDescription>
            Pulls your skills, education, experience, projects, and certifications automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Input
              label="Resume title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Backend Engineer"
            />
            <Input
              label="Target role (optional)"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="Junior Python Developer"
            />
            <Select
              label="Template"
              value={templateKey}
              onChange={(e) => setTemplateKey(e.target.value as 'classic_ats' | 'modern_clean')}
            >
              <option value="classic_ats">Classic single-column</option>
              <option value="modern_clean">Modern clean accent</option>
            </Select>
            <div className="flex items-end">
              <Button type="submit" className="w-full" loading={busy}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create draft
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Saved resumes strip */}
      <div className="space-y-2">
        <p className="text-[13px] font-semibold text-ink-muted">Your drafts</p>
        {isLoading && <Skeleton className="h-20 w-full rounded-clay-md" />}
        {resumes && resumes.length === 0 && (
          <EmptyState
            title="No resumes yet"
            description="Create your first draft above to start editing and exporting PDFs."
          />
        )}
        {resumes && resumes.length > 0 && (
          <div className="flex flex-wrap gap-2.5">
            {resumes.map((r) => (
              <div
                key={r.id}
                className={`flex items-center gap-2 rounded-clay-sm border px-3 py-2 transition-colors ${
                  activeId === r.id
                    ? 'border-brand bg-brand-soft shadow-clay-soft'
                    : 'border-line bg-surface'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className="text-left focus-visible:outline-none"
                >
                  <p className="text-sm font-semibold text-ink">{r.title}</p>
                  <p className="text-[13px] text-ink-muted">
                    {r.template_key === 'classic_ats' ? 'Classic' : 'Modern'}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${r.title}`}
                  onClick={() => setDeleteTarget(r)}
                  className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Split-screen editor & live A4 preview */}
      {detail && latestVersion && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle>{detail.title}</CardTitle>
                  {isDirty && <Badge tone="warn">Unsaved changes</Badge>}
                </div>
                <CardDescription>Version {latestVersion.label}</CardDescription>
              </div>
              <Button size="sm" onClick={() => void handleSave()} loading={busy}>
                <Save className="h-4 w-4" aria-hidden="true" />
                Save
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                label="Professional summary"
                rows={5}
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                hint="Keep it concise and grounded in real projects or work."
              />
              <Input
                label="Skills (comma-separated)"
                value={editSkills}
                onChange={(e) => setEditSkills(e.target.value)}
                placeholder="Python, FastAPI, PostgreSQL, Docker"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="secondary" onClick={() => void handlePreview()}>
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  Refresh preview
                </Button>
                <Button onClick={() => void handleDownloadPdf()}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download PDF
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card variant="flat" className="overflow-hidden bg-subtle/40">
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle>A4 preview</CardTitle>
              <Badge tone="neutral">
                {detail.template_key === 'classic_ats' ? 'Classic' : 'Modern'}
              </Badge>
            </CardHeader>
            <CardContent>
              {previewHtml ? (
                <iframe
                  title="Resume preview"
                  srcDoc={previewHtml}
                  sandbox=""
                  className="h-[460px] w-full rounded-clay-sm border border-line bg-white"
                />
              ) : (
                <EmptyState
                  title="Preview not loaded yet"
                  description="Click Refresh preview to render your A4 layout."
                  action={
                    <Button variant="secondary" size="sm" onClick={() => void handlePreview()}>
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      Load preview
                    </Button>
                  }
                />
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete resume draft?"
        description={
          deleteTarget ? `This permanently removes "${deleteTarget.title}".` : ''
        }
        confirmLabel="Delete"
        loading={busy}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
