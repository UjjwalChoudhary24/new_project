import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckSquare, Map, Sparkles, Square, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { apiFetch } from '@/lib/api'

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

  const [role, setRole] = useState('')
  const [missingSkills, setMissingSkills] = useState('')
  const [weeks, setWeeks] = useState(4)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data: roadmaps, isLoading } = useQuery({
    queryKey: ['roadmaps', user?.id],
    queryFn: async (): Promise<RoadmapData[]> => {
      const res = await apiFetch('/api/v1/roadmaps', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      return res.ok ? ((await res.json()) as RoadmapData[]) : []
    },
    enabled: Boolean(user && accessToken),
  })

  if (authLoading) return <Skeleton className="h-44 w-full rounded-xl" />

  if (!user || !accessToken) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Map className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Sign in to build your Career Roadmap</h1>
            <p className="text-sm text-ink-muted">Generate weekly learning milestones and track progress over time.</p>
          </div>
          <Link to="/login"><Button size="sm">Sign In</Button></Link>
        </CardContent>
      </Card>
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
          missing_skills: missingSkills.split(',').map((s) => s.trim()).filter(Boolean),
          duration_weeks: weeks,
        }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload?.error?.message || 'Unable to generate roadmap.')
      setRole('')
      setMissingSkills('')
      await queryClient.invalidateQueries({ queryKey: ['roadmaps', user.id] })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const toggleItem = async (roadmapId: string, item: RoadmapItemData) => {
    await apiFetch(`/api/v1/roadmaps/${roadmapId}/items/${item.id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ is_completed: !item.is_completed }),
    })
    await queryClient.invalidateQueries({ queryKey: ['roadmaps', user.id] })
  }

  const deleteRoadmap = async (id: string) => {
    await apiFetch(`/api/v1/roadmaps/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    await queryClient.invalidateQueries({ queryKey: ['roadmaps', user.id] })
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">AI Career Improvement Roadmap</h1>
        <p className="text-sm text-ink-muted">Weekly hands-on milestones covering skills, projects, certifications, interview prep, and resume improvements.</p>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-status-err/30 bg-status-errSoft p-3.5 text-xs text-status-err">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card>
        <CardHeader><CardTitle>Generate Personalized Roadmap</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleGenerate} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <input required value={role} onChange={(e) => setRole(e.target.value)} placeholder="Target Role" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
            <input value={missingSkills} onChange={(e) => setMissingSkills(e.target.value)} placeholder="Skills to close (comma-separated)" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
            <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs">
              <option value={4}>4 Weeks</option>
              <option value={6}>6 Weeks</option>
              <option value={8}>8 Weeks</option>
              <option value={12}>12 Weeks</option>
            </select>
            <Button type="submit" size="sm" disabled={submitting}>
              <Sparkles className="h-3.5 w-3.5" />
              {submitting ? 'Generating…' : 'Generate Plan'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {isLoading && <Skeleton className="h-40 w-full rounded-xl" />}

      {roadmaps?.map((rm) => (
        <Card key={rm.id}>
          <CardHeader className="flex-col items-start justify-between gap-2 space-y-0 sm:flex-row">
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-base">{rm.title}</CardTitle>
              <CardDescription>{rm.target_role} • {rm.duration_weeks} weeks</CardDescription>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Badge tone="brand" className="tabular-nums">{rm.progress_percent}% done</Badge>
              <button type="button" aria-label={`Delete ${rm.title}`} onClick={() => void deleteRoadmap(rm.id)} className="p-2 text-ink-faint hover:text-status-err">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {rm.items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void toggleItem(rm.id, item)}
                className="flex w-full items-start gap-2.5 rounded-lg border border-line bg-canvas p-3 text-left transition-colors hover:border-brand/40"
              >
                {item.is_completed ? (
                  <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" />
                ) : (
                  <Square className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" />
                )}
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-semibold ${item.is_completed ? 'line-through text-ink-faint' : 'text-ink'}`}>
                      Week {item.week_number}: {item.title}
                    </span>
                    <Badge tone="neutral">{item.category}</Badge>
                    <Badge tone={item.priority === 'high' ? 'err' : 'neutral'}>{item.priority}</Badge>
                  </div>
                  <p className="mt-0.5 text-ink-muted">{item.description}</p>
                </div>
              </button>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
