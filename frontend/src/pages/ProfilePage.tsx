import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Save, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { profileApi } from '@/lib/authApi'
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
  ScoreRing,
  Select,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useToast,
} from '@/components/ui'

type DeleteTarget = {
  label: string
  action: () => Promise<unknown>
  successMsg: string
}

export function ProfilePage() {
  const { user, accessToken, isLoading: authLoading } = useAuth()
  const queryClient = useQueryClient()
  const toast = useToast()

  const { data: profile, isLoading, isError, error } = useQuery({
    queryKey: ['candidate-profile', user?.id],
    queryFn: () => profileApi.get(accessToken!),
    enabled: Boolean(user && accessToken),
  })

  // Controlled overview form states synced cleanly with loaded profile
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
  const [busy, setBusy] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)

  useEffect(() => {
    if (!profile) return
    setHeadline(profile.headline ?? '')
    setSummary(profile.summary ?? '')
  }, [profile?.headline, profile?.summary, profile])

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['candidate-profile', user?.id] })

  if (authLoading) {
    return <Skeleton className="h-48 w-full rounded-clay-md" />
  }

  if (!user || !accessToken) {
    return (
      <EmptyState
        title="Sign in to manage your profile"
        description="Your structured profile, skills, projects, and certifications stay safely saved."
        action={
          <div className="flex gap-2">
            <Link to="/login">
              <Button variant="secondary" size="sm">Sign in</Button>
            </Link>
            <Link to="/register">
              <Button size="sm">Create account</Button>
            </Link>
          </div>
        }
      />
    )
  }

  const runAction = async (fn: () => Promise<unknown>, successMsg: string) => {
    setBusy(true)
    try {
      await fn()
      await refresh()
      toast.success(successMsg)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const handleSaveOverview = (e: FormEvent) => {
    e.preventDefault()
    void runAction(
      () =>
        profileApi.update(accessToken, {
          headline: headline.trim() || null,
          summary: summary.trim() || null,
        }),
      'Profile summary updated.',
    )
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    await runAction(deleteTarget.action, deleteTarget.successMsg)
    setDeleteTarget(null)
  }

  const overviewDirty =
    profile !== undefined &&
    (headline !== (profile.headline ?? '') || summary !== (profile.summary ?? ''))

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <h1 className="font-display text-[31px] leading-tight text-ink">Profile</h1>
          <p className="max-w-[65ch] text-base text-ink-muted">
            Your source of truth for Job Guidance, Resume Builder, and Skill Proof checks.
          </p>
        </div>
        {profile && (
          <ScoreRing
            value={profile.completion_score}
            size={92}
            stroke={11}
            tone={profile.completion_score >= 80 ? 'ok' : 'brand'}
            label="Profile ready"
          />
        )}
      </div>

      {isLoading && <Skeleton className="h-44 w-full rounded-clay-md" />}
      {isError && (
        <div
          role="alert"
          className="rounded-clay-sm border border-status-err/40 bg-status-errSoft p-4 text-sm font-medium text-status-err"
        >
          {error instanceof Error ? error.message : 'Unable to load profile.'}
        </div>
      )}

      {profile && (
        <Tabs defaultValue="overview">
          <TabsList className="no-scrollbar flex-nowrap overflow-x-auto">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="skills">Skills ({profile.skills.length})</TabsTrigger>
            <TabsTrigger value="educations">Education ({profile.educations.length})</TabsTrigger>
            <TabsTrigger value="experiences">Experience ({profile.experiences.length})</TabsTrigger>
            <TabsTrigger value="projects">Projects ({profile.projects.length})</TabsTrigger>
            <TabsTrigger value="certifications">Certifications ({profile.certifications.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                <div>
                  <CardTitle>Profile summary</CardTitle>
                  <CardDescription>Keep your headline and career focus crisp and factual.</CardDescription>
                </div>
                {overviewDirty && <Badge tone="warn">Unsaved changes</Badge>}
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveOverview} className="space-y-4">
                  <Input
                    label="Headline"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="Final-year CS student · Backend & Python"
                  />
                  <Textarea
                    label="Summary"
                    rows={4}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Brief factual overview of your background and target roles..."
                  />
                  <Button type="submit" loading={busy}>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    Save summary
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="skills">
            <Card>
              <CardHeader>
                <CardTitle>Skills</CardTitle>
                <CardDescription>
                  Newly added skills start as <Badge tone="neutral">claimed</Badge> until backed by
                  evidence in Skill Proof.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!skillName.trim()) return
                    void runAction(async () => {
                      await profileApi.addSkill(accessToken, {
                        name: skillName.trim(),
                        category: skillCategory,
                      })
                      setSkillName('')
                    }, 'Skill added.')
                  }}
                  className="flex flex-col gap-3 sm:flex-row sm:items-end"
                >
                  <Input
                    label="Skill name"
                    value={skillName}
                    onChange={(e) => setSkillName(e.target.value)}
                    placeholder="e.g. Python, PostgreSQL, React"
                    wrapperClassName="min-w-0 flex-1"
                  />
                  <Select
                    label="Category"
                    value={skillCategory}
                    onChange={(e) => setSkillCategory(e.target.value)}
                    wrapperClassName="sm:w-44"
                  >
                    <option value="language">Language</option>
                    <option value="framework">Framework</option>
                    <option value="database">Database</option>
                    <option value="tool">Tool</option>
                    <option value="cloud">Cloud</option>
                    <option value="ml_ai">ML / AI</option>
                    <option value="other">Other</option>
                  </Select>
                  <Button type="submit" loading={busy}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add skill
                  </Button>
                </form>

                {profile.skills.length === 0 ? (
                  <EmptyState
                    title="No skills added yet"
                    description="Add your first skill above to populate your skill shelf."
                  />
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {profile.skills.map((skill) => (
                      <div
                        key={skill.id}
                        className="flex items-center gap-2 rounded-pill border border-line bg-canvas/60 px-3.5 py-2 text-sm"
                      >
                        <span className="font-bold text-ink">{skill.name}</span>
                        <Badge tone={skill.proof_status === 'verified' ? 'ok' : 'neutral'}>
                          {skill.proof_status}
                        </Badge>
                        <button
                          type="button"
                          aria-label={`Remove ${skill.name}`}
                          onClick={() =>
                            setDeleteTarget({
                              label: `Remove skill "${skill.name}" from your profile?`,
                              action: () => profileApi.deleteSkill(accessToken, skill.id),
                              successMsg: 'Skill removed.',
                            })
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-pill text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="educations">
            <Card>
              <CardHeader>
                <CardTitle>Education</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!eduInst.trim() || !eduDegree.trim()) return
                    void runAction(async () => {
                      await profileApi.addEducation(accessToken, {
                        institution: eduInst.trim(),
                        degree: eduDegree.trim(),
                      })
                      setEduInst('')
                      setEduDegree('')
                    }, 'Education added.')
                  }}
                  className="grid gap-3 sm:grid-cols-3 sm:items-end"
                >
                  <Input
                    label="Institution"
                    value={eduInst}
                    onChange={(e) => setEduInst(e.target.value)}
                    placeholder="University or college"
                  />
                  <Input
                    label="Degree"
                    value={eduDegree}
                    onChange={(e) => setEduDegree(e.target.value)}
                    placeholder="e.g. B.Tech CS"
                  />
                  <Button type="submit" loading={busy}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add education
                  </Button>
                </form>

                {profile.educations.length === 0 ? (
                  <EmptyState title="No education entries yet" />
                ) : (
                  <div className="space-y-2">
                    {profile.educations.map((edu) => (
                      <div
                        key={edu.id}
                        className="flex items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas/55 p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-ink">{edu.degree}</p>
                          <p className="text-[14px] text-ink-muted">{edu.institution}</p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${edu.degree}`}
                          onClick={() =>
                            setDeleteTarget({
                              label: `Remove "${edu.degree}" from ${edu.institution}?`,
                              action: () => profileApi.deleteEducation(accessToken, edu.id),
                              successMsg: 'Education removed.',
                            })
                          }
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="experiences">
            <Card>
              <CardHeader>
                <CardTitle>Experience &amp; internships</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!expCompany.trim() || !expRole.trim()) return
                    void runAction(async () => {
                      await profileApi.addExperience(accessToken, {
                        experience_type: expType,
                        company: expCompany.trim(),
                        role_title: expRole.trim(),
                      })
                      setExpCompany('')
                      setExpRole('')
                    }, 'Experience added.')
                  }}
                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
                >
                  <Input
                    label="Company"
                    value={expCompany}
                    onChange={(e) => setExpCompany(e.target.value)}
                    placeholder="Acme Corp"
                  />
                  <Input
                    label="Role title"
                    value={expRole}
                    onChange={(e) => setExpRole(e.target.value)}
                    placeholder="Software Intern"
                  />
                  <Select
                    label="Type"
                    value={expType}
                    onChange={(e) => setExpType(e.target.value)}
                  >
                    <option value="internship">Internship</option>
                    <option value="full_time">Full-time</option>
                    <option value="freelance">Freelance</option>
                    <option value="part_time">Part-time</option>
                  </Select>
                  <Button type="submit" loading={busy}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add experience
                  </Button>
                </form>

                {profile.experiences.length === 0 ? (
                  <EmptyState title="No experience entries yet" />
                ) : (
                  <div className="space-y-2">
                    {profile.experiences.map((exp) => (
                      <div
                        key={exp.id}
                        className="flex items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas/55 p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-ink">{exp.role_title}</p>
                          <p className="text-[14px] capitalize text-ink-muted">
                            {exp.company} · {exp.experience_type.replace(/_/g, ' ')}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${exp.role_title}`}
                          onClick={() =>
                            setDeleteTarget({
                              label: `Remove "${exp.role_title}" at ${exp.company}?`,
                              action: () => profileApi.deleteExperience(accessToken, exp.id),
                              successMsg: 'Experience removed.',
                            })
                          }
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="projects">
            <Card>
              <CardHeader>
                <CardTitle>Projects</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!projTitle.trim()) return
                    void runAction(async () => {
                      await profileApi.addProject(accessToken, {
                        title: projTitle.trim(),
                        description: projDesc.trim() || undefined,
                      })
                      setProjTitle('')
                      setProjDesc('')
                    }, 'Project added.')
                  }}
                  className="grid gap-3 sm:grid-cols-3 sm:items-end"
                >
                  <Input
                    label="Project title"
                    value={projTitle}
                    onChange={(e) => setProjTitle(e.target.value)}
                    placeholder="REST API Service"
                  />
                  <Input
                    label="Short description"
                    value={projDesc}
                    onChange={(e) => setProjDesc(e.target.value)}
                    placeholder="What you built and why"
                  />
                  <Button type="submit" loading={busy}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add project
                  </Button>
                </form>

                {profile.projects.length === 0 ? (
                  <EmptyState title="No projects added yet" />
                ) : (
                  <div className="space-y-2">
                    {profile.projects.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas/55 p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-ink">{p.title}</p>
                          {p.description && (
                            <p className="text-[14px] text-ink-muted">{p.description}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${p.title}`}
                          onClick={() =>
                            setDeleteTarget({
                              label: `Remove project "${p.title}"?`,
                              action: () => profileApi.deleteProject(accessToken, p.id),
                              successMsg: 'Project removed.',
                            })
                          }
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="certifications">
            <Card>
              <CardHeader>
                <CardTitle>Certifications</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!certName.trim()) return
                    void runAction(async () => {
                      await profileApi.addCertification(accessToken, {
                        name: certName.trim(),
                        issuer: certIssuer.trim() || undefined,
                        credential_url: certUrl.trim() || undefined,
                      })
                      setCertName('')
                      setCertIssuer('')
                      setCertUrl('')
                    }, 'Certification added.')
                  }}
                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
                >
                  <Input
                    label="Certificate name"
                    value={certName}
                    onChange={(e) => setCertName(e.target.value)}
                    placeholder="AWS Cloud Practitioner"
                  />
                  <Input
                    label="Issuer"
                    value={certIssuer}
                    onChange={(e) => setCertIssuer(e.target.value)}
                    placeholder="Amazon Web Services"
                  />
                  <Input
                    label="Credential URL (optional)"
                    type="url"
                    value={certUrl}
                    onChange={(e) => setCertUrl(e.target.value)}
                    placeholder="https://..."
                  />
                  <Button type="submit" loading={busy}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add
                  </Button>
                </form>

                {profile.certifications.length === 0 ? (
                  <EmptyState title="No certifications added yet" />
                ) : (
                  <div className="space-y-2">
                    {profile.certifications.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-3 rounded-clay-sm border border-line bg-canvas/55 p-3.5"
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="font-bold text-ink">{c.name}</p>
                          <p className="text-[14px] text-ink-muted">
                            {c.issuer ?? 'Issuer not specified'}
                          </p>
                          <Badge tone={c.verification_status === 'verified' ? 'ok' : 'neutral'}>
                            {c.verification_status}
                          </Badge>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${c.name}`}
                          onClick={() =>
                            setDeleteTarget({
                              label: `Remove certification "${c.name}"?`,
                              action: () => profileApi.deleteCertification(accessToken, c.id),
                              successMsg: 'Certification removed.',
                            })
                          }
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-clay-sm text-ink-muted hover:bg-status-errSoft hover:text-status-err"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Remove item?"
        description={deleteTarget?.label ?? ''}
        confirmLabel="Remove"
        loading={busy}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
