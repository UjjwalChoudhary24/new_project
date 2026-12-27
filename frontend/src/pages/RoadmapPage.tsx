import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckSquare, Sparkles, Square, Trash2 } from 'lucide-react'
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
  useToast,
} from '@/components/ui'

interface RoadmapItemData {
  id: string
  week_number: number
  category: string
  priority: string
  title: string
  description: string
  is_completed: boolean
}

interface RoadmapData {
  id: string
  title: string
  target_role: string
  duration_weeks: number
  progress_percent: number
  items: RoadmapItemData[]
}

export function RoadmapPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()
  const toast = useToast()

  const [role, setRole] = useState('')
  const [missingSkills, setMissingSkills] = useState('')
  const [weeks, setWeeks] = useState(4)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<RoadmapData | null>(null)

  const { data: roadmaps, isLoading } = useQuery({
    queryKey: ['roadmaps', user?.id],
    queryFn: async (): Promise<RoadmapData[]> => {
      const res = await apiFetch('/api/v1/roadmaps', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) throw new Error('Unable to load roadmaps.')
      return (await res.json()) as RoadmapData[]
    },
    enabled: Boolean(user && accessToken),
  })

  if (authLoading) return <Skeleton className="h-44 w-full rounded-clay-md" />

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in to build your career roadmap"
        description="Generate weekly learning milestones and track steady progress over time."
        action={
          <Link to="/login">
            <Button size="sm">Sign in</Button>
          </Link>
        }
      />
    )
  }

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault()
    if (!role.trim()) return
    setError(null)
    setSubmitting(true)
    try {
      const res = await apiFetch('/api/v1/roadmaps/generate', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          target_role: role.trim(),
          missing_skills: missingSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          duration_weeks: weeks,
        }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload?.error?.message || 'Unable to generate roadmap.')
      setRole('')
      setMissingSkills('')
      await queryClient.invalidateQueries({ queryKey: ['roadmaps', user.id] })
      toast.success('Roadmap generated.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Generation failed.'
      setError(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const toggleItem = async (roadmapId: string, item: RoadmapItemData) => {
    try {
      const res = await apiFetch(`/api/v1/roadmaps/${roadmapId}/items/${item.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ is_completed: !item.is_completed }),
      })
      if (!res.ok) {
        toast.error('Could not update milestone.')
        return
      }
      await queryClient.invalidateQueries({ queryKey: ['roadmaps', user.id] })
    } catch {
      toast.error('Network error while updating milestone.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      const res = await apiFetch(`/api/v1/roadmaps/${deleteTarget.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        await queryClient.invalidateQueries({ queryKey: ['roadmaps', user.id] })
        toast.success('Roadmap deleted.')
      } else {
        toast.error('Could not delete roadmap.')
      }
    } catch {
      toast.error('Network error while deleting roadmap.')
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-[31px] leading-tight text-ink">Career roadmap</h1>
        <p className="max-w-[65ch] text-base text-ink-muted">
          Weekly hands-on milestones covering skills, projects, certifications, interview prep, and
          resume improvements.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-clay-sm border border-status-err/40 bg-status-errSoft p-3.5 text-sm font-medium text-status-err"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Create a personalized roadmap</CardTitle>
          <CardDescription>Pick a target role and optional skills you want to strengthen.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => void handleGenerate(e)}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
          >
            <Input
              label="Target role"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Backend Engineer"
            />
            <Input
              label="Skills to close"
              value={missingSkills}
              onChange={(e) => setMissingSkills(e.target.value)}
              placeholder="Docker, SQL, Redis"
            />
            <Select
              label="Duration"
              value={String(weeks)}
              onChange={(e) => setWeeks(Number(e.target.value))}
            >
              <option value="4">4 weeks</option>
              <option value="6">6 weeks</option>
              <option value="8">8 weeks</option>
              <option value="12">12 weeks</option>
            </Select>
            <Button type="submit" loading={submitting}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Generating...' : 'Generate plan'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {isLoading && <Skeleton className="h-40 w-full rounded-clay-md" />}

      {!isLoading && (!roadmaps || roadmaps.length === 0) && (
        <EmptyState
          title="No roadmaps yet"
          description="Generate your first weekly plan above to start tracking milestones."
        />
      )}

      {roadmaps?.map((rm) => (
        <Card key={rm.id}>
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
            <div className="min-w-0 space-y-1">
              <CardTitle>{rm.title}</CardTitle>
              <CardDescription>
                {rm.target_role} · {rm.duration_weeks} weeks
              </CardDescription>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Badge tone="brand" className="tabular-nums">
                {rm.progress_percent}% done
              </Badge>
              <button
                type="button"
                aria-label={`Delete ${rm.title}`}
                onClick={() => setDeleteTarget(rm)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="h-3 w-full overflow-hidden rounded-pill bg-clay-raw shadow-clay-pressed">
              <div
                className="h-full rounded-pill bg-clay-mint transition-all duration-300"
                style={{ width: `${rm.progress_percent}%` }}
              />
            </div>
            <div className="space-y-2">
              {rm.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void toggleItem(rm.id, item)}
                  className="flex w-full items-start gap-3 rounded-clay-sm border border-line bg-canvas/55 p-3.5 text-left transition-colors hover:border-brand/50 hover:bg-subtle/60"
                >
                  {item.is_completed ? (
                    <CheckSquare className="mt-0.5 h-5 w-5 shrink-0 text-status-ok" aria-hidden="true" />
                  ) : (
                    <Square className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-bold ${
                          item.is_completed ? 'text-ink-muted line-through' : 'text-ink'
                        }`}
                      >
                        Week {item.week_number}: {item.title}
                      </span>
                      <Badge tone="neutral">{item.category}</Badge>
                      <Badge tone={item.priority === 'high' ? 'err' : 'neutral'}>
                        {item.priority}
                      </Badge>
                    </div>
                    <p className="text-[14px] text-ink-muted">{item.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete roadmap?"
        description={
          deleteTarget ? `Permanently delete "${deleteTarget.title}" and its milestones?` : ''
        }
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  )
}
