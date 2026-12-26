import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, UserCircle } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { profileApi } from '@/lib/authApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'

type TabKey = 'overview' | 'skills' | 'educations' | 'experiences' | 'projects' | 'certifications'

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'skills', label: 'Skills' },
  { key: 'educations', label: 'Education' },
  { key: 'experiences', label: 'Experience' },
  { key: 'projects', label: 'Projects' },
  { key: 'certifications', label: 'Certifications' },
]

export function ProfilePage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<TabKey>('overview')
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)

  const { data: profile, isLoading, isError, error } = useQuery({
    queryKey: ['candidate-profile', user?.id],
    queryFn: () => profileApi.get(accessToken!),
    enabled: Boolean(user && accessToken),
  })

  // Form states
  const [headline, setHeadline] = useState('')
  const [summary, setSummary] = useState('')
  const [skillName, setSkillName] = useState('')
  const [skillCategory, setSkillCategory] = useState('language')
  const [eduInst, setEduInst] = useState('')
  const [eduDegree, setEduDegree] = useState('')
  const [expCompany, setExpCompany] = useState('')
  const [expRole, setExpRole] = useState('')
  const [expType, setExpType] = useState('internship')
  const [projTitle, setProjTitle] = useState('')
  const [projDesc, setProjDesc] = useState('')
  const [certName, setCertName] = useState('')
  const [certIssuer, setCertIssuer] = useState('')
  const [certUrl, setCertUrl] = useState('')

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['candidate-profile', user?.id] })

  if (authLoading) {
    return <Skeleton className="h-48 w-full rounded-xl" />
  }

  if (!user || !accessToken) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <UserCircle className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">Sign in to manage your Candidate Profile</h1>
            <p className="text-sm text-ink-muted">
              Your structured profile, skills, projects, and certifications are stored securely in PostgreSQL.
            </p>
          </div>
          <div className="flex gap-2">
            <Link to="/login">
              <Button variant="secondary" size="sm">Sign In</Button>
            </Link>
            <Link to="/register">
              <Button size="sm">Create Account</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    )
  }

  const runAction = async (fn: () => Promise<unknown>, successMsg: string) => {
    setFeedback(null)
    try {
      await fn()
      await refresh()
      setFeedback({ tone: 'ok', text: successMsg })
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Action failed. Please try again.',
      })
    }
  }

  const handleSaveOverview = (e: FormEvent) => {
    e.preventDefault()
    void runAction(
      () =>
        profileApi.update(accessToken, {
          headline: headline.trim() || profile?.headline || null,
          summary: summary.trim() || profile?.summary || null,
        }),
      'Profile summary updated.',
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Candidate Profile</h1>
          <p className="text-sm text-ink-muted">
            Structured source of truth used by Job Guidance, Resume Builder, and Evidence Cross-Checking.
          </p>
        </div>
        {profile && (
          <div className="w-full max-w-xs space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink-muted">Profile Completion</span>
              <span className="font-semibold text-ink tabular-nums">{profile.completion_score}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className="h-full rounded-full bg-brand transition-all duration-300"
                style={{ width: `${profile.completion_score}%` }}
              />
            </div>
          </div>
        )}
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

      <div className="no-scrollbar flex flex-nowrap gap-1 overflow-x-auto border-b border-line pb-2 lg:flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors sm:py-1.5 ${
              tab === t.key ? 'bg-brand-soft text-brand' : 'text-ink-muted hover:bg-subtle hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading && <Skeleton className="h-44 w-full rounded-xl" />}
      {isError && (
        <div className="rounded-lg border border-status-err/30 bg-status-errSoft p-4 text-xs text-status-err">
          {error instanceof Error ? error.message : 'Unable to load profile.'}
        </div>
      )}

      {profile && tab === 'overview' && (
        <Card>
          <CardHeader>
            <CardTitle>Profile Summary</CardTitle>
            <CardDescription>Keep your headline and career focus crisp and factual.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveOverview} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-ink">Headline</label>
                <input
                  type="text"
                  defaultValue={profile.headline ?? ''}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Final-Year CS Student • Backend & Python"
                  className="h-9 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink outline-none focus:border-brand"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-ink">Summary</label>
                <textarea
                  rows={4}
                  defaultValue={profile.summary ?? ''}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Brief factual overview of your background and target roles..."
                  className="w-full rounded-lg border border-line bg-canvas p-3 text-sm text-ink outline-none focus:border-brand"
                />
              </div>
              <Button type="submit" size="sm">Save Summary</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {profile && tab === 'skills' && (
        <Card>
          <CardHeader>
            <CardTitle>Skills</CardTitle>
            <CardDescription>
              Newly added skills start as <Badge tone="neutral">claimed</Badge> until backed by evidence or assessment.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!skillName.trim()) return
                void runAction(async () => {
                  await profileApi.addSkill(accessToken, { name: skillName, category: skillCategory })
                  setSkillName('')
                }, 'Skill added.')
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <input
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                placeholder="e.g. Python, PostgreSQL, React"
                className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 text-sm text-ink outline-none focus:border-brand sm:h-9"
              />
              <select
                value={skillCategory}
                onChange={(e) => setSkillCategory(e.target.value)}
                className="h-10 rounded-lg border border-line bg-canvas px-3 text-xs text-ink sm:h-9"
              >
                <option value="language">Language</option>
                <option value="framework">Framework</option>
                <option value="database">Database</option>
                <option value="tool">Tool</option>
                <option value="cloud">Cloud</option>
                <option value="ml_ai">ML / AI</option>
                <option value="other">Other</option>
              </select>
              <Button type="submit" size="sm">
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </form>

            <div className="flex flex-wrap gap-2">
              {profile.skills.length === 0 && (
                <p className="text-xs text-ink-muted">No skills added yet.</p>
              )}
              {profile.skills.map((skill) => (
                <div
                  key={skill.id}
                  className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs"
                >
                  <span className="font-medium text-ink">{skill.name}</span>
                  <Badge tone="neutral">{skill.proof_status}</Badge>
                  <button
                    type="button"
                    aria-label={`Remove ${skill.name}`}
                    onClick={() =>
                      void runAction(() => profileApi.deleteSkill(accessToken, skill.id), 'Skill removed.')
                    }
                    className="text-ink-faint hover:text-status-err"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {profile && tab === 'educations' && (
        <Card>
          <CardHeader><CardTitle>Education</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!eduInst.trim() || !eduDegree.trim()) return
                void runAction(async () => {
                  await profileApi.addEducation(accessToken, { institution: eduInst, degree: eduDegree })
                  setEduInst('')
                  setEduDegree('')
                }, 'Education added.')
              }}
              className="grid gap-2 sm:grid-cols-3"
            >
              <input value={eduInst} onChange={(e) => setEduInst(e.target.value)} placeholder="Institution" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
              <input value={eduDegree} onChange={(e) => setEduDegree(e.target.value)} placeholder="Degree (e.g. B.Tech CS)" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
              <Button type="submit" size="sm"><Plus className="h-3.5 w-3.5" />Add Education</Button>
            </form>
            {profile.educations.map((edu) => (
              <div key={edu.id} className="flex items-center justify-between rounded-lg border border-line bg-canvas p-3 text-xs">
                <div>
                  <p className="font-semibold text-ink">{edu.degree}</p>
                  <p className="text-ink-muted">{edu.institution}</p>
                </div>
                <button type="button" onClick={() => void runAction(() => profileApi.deleteEducation(accessToken, edu.id), 'Education removed.')} className="text-ink-faint hover:text-status-err">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {profile && tab === 'experiences' && (
        <Card>
          <CardHeader><CardTitle>Experience &amp; Internships</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!expCompany.trim() || !expRole.trim()) return
                void runAction(async () => {
                  await profileApi.addExperience(accessToken, {
                    experience_type: expType,
                    company: expCompany,
                    role_title: expRole,
                  })
                  setExpCompany('')
                  setExpRole('')
                }, 'Experience added.')
              }}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
            >
              <input value={expCompany} onChange={(e) => setExpCompany(e.target.value)} placeholder="Company" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
              <input value={expRole} onChange={(e) => setExpRole(e.target.value)} placeholder="Role Title" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
              <select value={expType} onChange={(e) => setExpType(e.target.value)} className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs">
                <option value="internship">Internship</option>
                <option value="full_time">Full-time</option>
                <option value="freelance">Freelance</option>
                <option value="part_time">Part-time</option>
              </select>
              <Button type="submit" size="sm"><Plus className="h-3.5 w-3.5" />Add</Button>
            </form>
            {profile.experiences.map((exp) => (
              <div key={exp.id} className="flex items-center justify-between rounded-lg border border-line bg-canvas p-3 text-xs">
                <div>
                  <p className="font-semibold text-ink">{exp.role_title}</p>
                  <p className="text-ink-muted">{exp.company} • {exp.experience_type}</p>
                </div>
                <button type="button" onClick={() => void runAction(() => profileApi.deleteExperience(accessToken, exp.id), 'Experience removed.')} className="text-ink-faint hover:text-status-err">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {profile && tab === 'projects' && (
        <Card>
          <CardHeader><CardTitle>Projects</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!projTitle.trim()) return
                void runAction(async () => {
                  await profileApi.addProject(accessToken, {
                    title: projTitle,
                    description: projDesc || undefined,
                  })
                  setProjTitle('')
                  setProjDesc('')
                }, 'Project added.')
              }}
              className="grid gap-2 sm:grid-cols-3"
            >
              <input value={projTitle} onChange={(e) => setProjTitle(e.target.value)} placeholder="Project Title" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
              <input value={projDesc} onChange={(e) => setProjDesc(e.target.value)} placeholder="Short Description" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
              <Button type="submit" size="sm"><Plus className="h-3.5 w-3.5" />Add Project</Button>
            </form>
            {profile.projects.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-lg border border-line bg-canvas p-3 text-xs">
                <div>
                  <p className="font-semibold text-ink">{p.title}</p>
                  {p.description && <p className="text-ink-muted">{p.description}</p>}
                </div>
                <button type="button" onClick={() => void runAction(() => profileApi.deleteProject(accessToken, p.id), 'Project removed.')} className="text-ink-faint hover:text-status-err">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {profile && tab === 'certifications' && (
        <Card>
          <CardHeader><CardTitle>Certifications</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!certName.trim()) return
                void runAction(async () => {
                  await profileApi.addCertification(accessToken, {
                    name: certName,
                    issuer: certIssuer || undefined,
                    credential_url: certUrl || undefined,
                  })
                  setCertName('')
                  setCertIssuer('')
                  setCertUrl('')
                }, 'Certification added.')
              }}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
            >
              <input value={certName} onChange={(e) => setCertName(e.target.value)} placeholder="Certificate Name" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
              <input value={certIssuer} onChange={(e) => setCertIssuer(e.target.value)} placeholder="Issuer" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
              <input value={certUrl} onChange={(e) => setCertUrl(e.target.value)} placeholder="Credential URL (optional)" className="h-9 rounded-lg border border-line bg-canvas px-3 text-sm" />
              <Button type="submit" size="sm"><Plus className="h-3.5 w-3.5" />Add</Button>
            </form>
            {profile.certifications.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-lg border border-line bg-canvas p-3 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-ink">{c.name}</p>
                  <p className="text-ink-muted">{c.issuer ?? 'Issuer not specified'}</p>
                  <Badge tone="neutral">{c.verification_status}</Badge>
                </div>
                <button type="button" onClick={() => void runAction(() => profileApi.deleteCertification(accessToken, c.id), 'Certification removed.')} className="text-ink-faint hover:text-status-err">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
