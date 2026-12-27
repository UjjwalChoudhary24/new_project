import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Compass,
  FileSearch,
  FileText,
  Globe,
  GraduationCap,
  Layers,
  Map,
  MessageSquare,
  Mic,
  Quote,
  ShieldCheck,
  Sparkles,
  UserCircle,
  Users,
} from 'lucide-react'
import { HeadlineFontPicker } from '@/components/layout/HeadlineFontPicker'
import { PublicLayout } from '@/components/layout/PublicLayout'
import { useSmoothScroll } from '@/components/layout/SmoothScrollProvider'
import {
  Badge,
  Buddy,
  Button,
  Card,
  CardContent,
  ClayPath,
  Hills,
  SkillPiece,
  StepBubble,
  Textarea,
  type PathStep,
  type SkillClayState,
} from '@/components/ui'

const HERO_HIGHLIGHTS = [
  {
    title: 'Build your profile',
    description: 'Shape an identity around your real skills, projects, and experience.',
    icon: UserCircle,
    tone: 'bg-clay-lavender',
  },
  {
    title: 'Prove your skills',
    description: 'Link projects, certifications, and practical evidence behind each claim.',
    icon: ShieldCheck,
    tone: 'bg-clay-mint',
  },
  {
    title: 'Discover opportunities',
    description: 'Explore relevant roles and see clearly how your profile aligns.',
    icon: Globe,
    tone: 'bg-clay-sun',
  },
  {
    title: 'Grow your career',
    description: 'Turn skill gaps into calm, measurable learning milestones.',
    icon: Map,
    tone: 'bg-clay-pink',
  },
]

const PROBLEMS = [
  {
    title: 'Resume overload',
    text: 'Recruiters sift through stacks of similar resumes trying to spot real capability.',
  },
  {
    title: 'Unclear skill claims',
    text: 'Candidates list skills without an easy place to attach supporting work.',
  },
  {
    title: 'Hard job matching',
    text: 'It is difficult to tell which roles genuinely fit your current profile.',
  },
  {
    title: 'Limited feedback',
    text: 'Most applicants receive little actionable guidance after applying.',
  },
  {
    title: 'Disconnected tools',
    text: 'Resumes, projects, applications, learning, and networking live far apart.',
  },
]

const PILLARS = [
  { step: 'BUILD', text: 'Create your profile and craft clean, job-focused resumes.', color: 'bg-clay-lavender' },
  { step: 'PROVE', text: 'Connect projects, skills, certifications, and assessments.', color: 'bg-clay-mint' },
  { step: 'MATCH', text: 'Explore transparent, evidence-backed compatibility insights.', color: 'bg-clay-sun' },
  { step: 'GROW', text: 'Follow personalized feedback and weekly career roadmaps.', color: 'bg-clay-pink' },
]

const FEATURED_TOOLS = [
  { title: 'AI Resume Builder', text: 'Structured, job-focused resumes tied to real facts.', icon: FileText, to: '/features' },
  { title: 'Resume Analyzer', text: 'Strengths, improvement areas, and role alignment.', icon: FileSearch, to: '/features' },
  { title: 'Evidence Passport', text: 'Skills, projects, and proof in one shareable profile.', icon: ShieldCheck, to: '/evidence-passport' },
  { title: 'MatchAI', text: 'Clear explanations of why a role fits or has gaps.', icon: Sparkles, to: '/matchai' },
  { title: 'Job Discovery', text: 'Relevant opportunities sorted by your career interests.', icon: Globe, to: '/features' },
  { title: 'Skill Verification Lab', text: 'Demonstrate capabilities through practical work.', icon: BadgeCheck, to: '/evidence-passport' },
  { title: 'Career Roadmap', text: 'Turn gaps into actionable weekly milestones.', icon: Map, to: '/career-roadmap' },
  { title: 'Recruiter Intelligence', text: 'Structured candidate review backed by consent.', icon: Briefcase, to: '/recruiters' },
  { title: 'OpportuneX Connect', text: 'Build connections and share career milestones.', icon: Users, to: '/features' },
  { title: 'Interview Studio', text: 'Planned space for technical and behavioral prep.', icon: Mic, to: '/features' },
]

const HOW_STEPS: PathStep[] = [
  {
    id: 'profile',
    label: 'Profile',
    state: 'done',
    title: 'Create your profile',
    description: 'Build your professional identity with education, experience, skills, and projects.',
    actionLabel: 'Get started free',
    href: '/register',
  },
  {
    id: 'evidence',
    label: 'Evidence',
    state: 'now',
    title: 'Add your evidence',
    description: 'Connect public GitHub repos, Hugging Face work, certifications, and project links.',
    actionLabel: 'Explore Evidence Passport',
    href: '/evidence-passport',
  },
  {
    id: 'discover',
    label: 'Discover',
    state: 'ahead',
    title: 'Discover opportunities',
    description: 'Browse roles and understand your compatibility with requirement-level breakdowns.',
    actionLabel: 'Explore MatchAI',
    href: '/matchai',
  },
  {
    id: 'grow',
    label: 'Grow',
    state: 'ahead',
    title: 'Improve and grow',
    description: 'Use feedback, rejection insights, and weekly roadmaps to close real gaps.',
    actionLabel: 'See Career Roadmap',
    href: '/career-roadmap',
  },
  {
    id: 'connect',
    label: 'Connect',
    state: 'ahead',
    title: 'Connect with recruiters',
    description: 'Share only the proof you authorize through time-bound, revocable access grants.',
    actionLabel: 'How recruiting works',
    href: '/recruiters',
  },
]

const AUDIENCES = [
  {
    title: 'Students & freshers',
    icon: GraduationCap,
    tone: 'bg-clay-lavender',
    points: [
      'Create your first structured resume',
      'Showcase academic and personal projects',
      'Discover internships and entry-level roles',
      'Spot skill gaps early',
    ],
    cta: 'Explore candidate tools',
    to: '/candidates',
  },
  {
    title: 'Professionals',
    icon: UserCircle,
    tone: 'bg-clay-mint',
    points: [
      'Tailor resumes without losing truth',
      'Build an evidence-backed profile',
      'Compare roles and growth paths',
      'Track applications in one board',
    ],
    cta: 'Build your profile',
    to: '/register',
  },
  {
    title: 'Recruiters',
    icon: Briefcase,
    tone: 'bg-clay-sun',
    points: [
      'Publish open roles and requirements',
      'Review candidate-authorized evidence',
      'Compare skills side by side',
      'Share clear, job-related feedback',
    ],
    cta: 'Explore recruiter tools',
    to: '/recruiters',
  },
  {
    title: 'Institutions',
    icon: Layers,
    tone: 'bg-clay-pink',
    points: [
      'Help students go beyond plain resumes',
      'Organize project and skill evidence',
      'Support readiness and guidance workflows',
      'Explore campus partnerships',
    ],
    cta: 'Contact our team',
    to: '/contact',
  },
]

const SAMPLE_JOBS = [
  {
    id: 'backend',
    label: 'Backend Engineer',
    jd: 'We are looking for someone who knows Python, FastAPI, SQL, PostgreSQL, Docker, and Git.',
  },
  {
    id: 'frontend',
    label: 'Frontend Developer',
    jd: 'Build accessible interfaces using React, TypeScript, CSS, Tailwind, Git, and testing.',
  },
]

const KNOWN_SKILLS = [
  'Python',
  'FastAPI',
  'SQL',
  'PostgreSQL',
  'Docker',
  'Git',
  'React',
  'TypeScript',
  'Tailwind',
  'CSS',
  'testing',
]

export function LandingPage() {
  const { scrollTo } = useSmoothScroll()
  const [sampleJob, setSampleJob] = useState(SAMPLE_JOBS[0].id)
  const [jdText, setJdText] = useState(SAMPLE_JOBS[0].jd)
  const [provenDemo, setProvenDemo] = useState<Set<string>>(() => new Set(['python']))
  const [justFired, setJustFired] = useState<string | null>(null)
  const [selectedStepId, setSelectedStepId] = useState('evidence')

  const extracted = useMemo(() => {
    const lower = jdText.toLowerCase()
    const claimed = new Set(['sql', 'git', 'react', 'css'])
    return KNOWN_SKILLS.filter((k) => lower.includes(k.toLowerCase())).map((name) => {
      const key = name.toLowerCase()
      const state: SkillClayState = provenDemo.has(key)
        ? 'verified'
        : claimed.has(key)
          ? 'claimed'
          : 'missing'
      return { name, key, state }
    })
  }, [jdText, provenDemo])

  const verifiedCount = extracted.filter((s) => s.state === 'verified').length

  const toggleProve = (key: string) => {
    setProvenDemo((prev) => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
        setJustFired(null)
      } else {
        next.add(key)
        setJustFired(key)
      }
      return next
    })
  }

  const activeHowStep = HOW_STEPS.find((s) => s.id === selectedStepId) ?? HOW_STEPS[1]

  return (
    <PublicLayout>
      {/* Hero — open sky from pixel 0, no top bar clutter */}
      <section className="relative overflow-hidden pt-8 sm:pt-16">
        <div className="mx-auto flex max-w-4xl flex-col items-center px-4 text-center sm:px-6">
          <div className="mb-5 inline-flex items-center gap-2.5 rounded-pill border border-line/80 bg-surface py-1.5 pl-1.5 pr-4 shadow-clay-soft">
            <img
              src="/opportunex-mark.png"
              alt=""
              className="h-8 w-8 rounded-pill bg-[#F9F3F1] object-cover"
              width={32}
              height={32}
            />
            <span className="text-[13px] font-extrabold text-brand">
              OpportuneX · AI Career Intelligence
            </span>
          </div>

          <Buddy face="hello" size="md" bob className="mb-5" />

          <h1 className="font-display text-[clamp(38px,6.8vw,70px)] leading-[1.06] tracking-tight text-ink">
            Your skills deserve more than just a resume.
          </h1>
          <p className="mt-4 max-w-[54ch] text-[17px] leading-[1.55] text-ink-muted sm:text-[20px]">
            Build your professional identity, showcase real skills, discover opportunities, and
            connect with recruiters through one calm, honest platform.
          </p>

          <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row">
            <Link to="/register">
              <Button size="lg">
                Get started free
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => scrollTo('#try-it', { offset: -28 })}
            >
              Try a sample job
            </Button>
          </div>

          <p className="mt-4 text-[14px] font-bold text-ink-muted">
            One platform. Better opportunities. Stronger career decisions.
          </p>

          {/* Preview Headline Font Picker */}
          <div className="mt-8 flex flex-col items-center gap-2">
            <span className="text-[13px] font-bold text-ink-muted">Pick a headline font</span>
            <HeadlineFontPicker compact />
          </div>

          {/* 4 Hero Highlight Cards */}
          <div className="mt-10 grid w-full max-w-[1040px] gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
            {HERO_HIGHLIGHTS.map((card) => {
              const Icon = card.icon
              return (
                <Card key={card.title}>
                  <CardContent className="space-y-2.5 p-5">
                    <span
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-clay-sm text-clay-ink shadow-clay-raised ${card.tone}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h2 className="text-[17px] font-extrabold text-ink">{card.title}</h2>
                    <p className="text-[14px] leading-relaxed text-ink-muted">{card.description}</p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
        <Hills className="mt-10 sm:mt-14" />
      </section>

      <div className="mx-auto max-w-[1080px] space-y-14 px-4 pt-10 sm:space-y-20 sm:px-6 sm:pt-14">
        {/* Interactive sample workbench */}
        <section id="try-it">
          <Card variant="hero">
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[clamp(26px,4vw,36px)] leading-tight text-ink">
                    Try it with a sample job
                  </h2>
                  <p className="mt-1 text-[15px] text-ink-muted">
                    Tap any clay skill piece to attach sample evidence and watch it turn glossy mint.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="ok" className="tabular-nums">
                    {verifiedCount}/{extracted.length} verified
                  </Badge>
                  <Badge tone="warn">Sample data</Badge>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {SAMPLE_JOBS.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    aria-pressed={sampleJob === job.id}
                    onClick={() => {
                      setSampleJob(job.id)
                      setJdText(job.jd)
                    }}
                    className={`min-h-[42px] rounded-pill px-4 text-[14px] font-extrabold transition-all duration-150 ${
                      sampleJob === job.id
                        ? 'bg-clay-lavender text-clay-ink shadow-clay-raised'
                        : 'border border-line bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    {job.label}
                  </button>
                ))}
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <Textarea
                  label="Sample job description"
                  rows={4}
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  hint="Runs locally in your browser on sample data."
                />
                <div className="space-y-2">
                  <p className="text-[13px] font-bold text-ink">
                    Skills found (tap a piece to toggle proof)
                  </p>
                  <div className="flex min-h-[128px] flex-wrap content-start gap-2.5 rounded-clay-sm border border-edge bg-canvas/55 p-4">
                    {extracted.length === 0 ? (
                      <p className="text-[15px] text-ink-muted">
                        Mention skills like Python, SQL, FastAPI, Docker, or React.
                      </p>
                    ) : (
                      extracted.map((s) => (
                        <SkillPiece
                          key={s.key}
                          name={s.name}
                          state={s.state}
                          justVerified={justFired === s.key}
                          onClick={() => toggleProve(s.key)}
                        />
                      ))
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Problem section */}
        <section className="space-y-6">
          <div className="max-w-[66ch] space-y-2">
            <h2 className="font-display text-[clamp(28px,4vw,40px)] leading-tight text-ink">
              Traditional hiring doesn&apos;t show the complete picture.
            </h2>
            <p className="text-[17px] text-ink-muted">
              A resume describes skills and education, but it rarely demonstrates what someone can
              actually build or accomplish.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PROBLEMS.map((p, idx) => (
              <Card key={p.title} variant="flat" className="bg-surface/80">
                <CardContent className="space-y-2 p-5">
                  <span className="font-display text-[22px] text-brand tabular-nums">
                    0{idx + 1}
                  </span>
                  <h3 className="text-[16px] font-extrabold text-ink">{p.title}</h3>
                  <p className="text-[14px] leading-relaxed text-ink-muted">{p.text}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Solution pillars */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-[60ch] space-y-2">
              <h2 className="font-display text-[clamp(28px,4vw,40px)] leading-tight text-ink">
                One platform to build, prove, match, and grow.
              </h2>
              <p className="text-[17px] text-ink-muted">
                Profiles, skill evidence, job matching, recruiter insights, and growth roadmaps live
                together in one calm ecosystem.
              </p>
            </div>
            <Link to="/features">
              <Button variant="secondary">
                Explore the platform
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PILLARS.map((item) => (
              <div
                key={item.step}
                className={`rounded-clay-md p-6 text-clay-ink shadow-clay-raised ${item.color}`}
              >
                <p className="font-display text-[26px] font-bold">{item.step}</p>
                <p className="mt-2 text-[15px] font-bold leading-snug opacity-90">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Featured Features */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-[60ch] space-y-2">
              <h2 className="font-display text-[clamp(28px,4vw,40px)] leading-tight text-ink">
                Everything your career needs, in one place.
              </h2>
              <p className="text-[17px] text-ink-muted">
                From your first resume to your next role, practical tools for every stage.
              </p>
            </div>
            <Link to="/features">
              <Button variant="secondary">View all features</Button>
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {FEATURED_TOOLS.map((tool) => {
              const Icon = tool.icon
              return (
                <Link key={tool.title} to={tool.to} className="group block">
                  <Card className="h-full transition-transform duration-150 group-hover:-translate-y-1">
                    <CardContent className="space-y-2.5 p-5">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-clay-sm bg-canvas text-brand">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="text-[16px] font-extrabold text-ink">{tool.title}</h3>
                      <p className="text-[14px] leading-snug text-ink-muted">{tool.text}</p>
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>
        </section>

        {/* How it works — 5-stone ClayPath */}
        <section id="how-it-works" className="space-y-5">
          <div className="text-center">
            <h2 className="font-display text-[clamp(28px,4vw,40px)] leading-tight text-ink">
              Your career journey, simplified.
            </h2>
            <p className="mt-1 text-[17px] text-ink-muted">
              Five small stones. Tap one to see what happens.
            </p>
          </div>
          <ClayPath steps={HOW_STEPS} selectedId={selectedStepId} onSelect={setSelectedStepId} />
          <StepBubble
            title={activeHowStep.title}
            description={activeHowStep.description}
            actionLabel={activeHowStep.actionLabel}
            href={activeHowStep.href}
            state={activeHowStep.state}
          />
        </section>

        {/* Audience section */}
        <section className="space-y-6">
          <h2 className="font-display text-[clamp(28px,4vw,40px)] leading-tight text-ink">
            Built for everyone moving forward.
          </h2>
          <div className="grid gap-5 md:grid-cols-2">
            {AUDIENCES.map((aud) => {
              const Icon = aud.icon
              return (
                <Card key={aud.title}>
                  <CardContent className="flex h-full flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <span
                        className={`inline-flex h-12 w-12 items-center justify-center rounded-clay-sm text-clay-ink shadow-clay-raised ${aud.tone}`}
                      >
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-[24px] text-ink">{aud.title}</h3>
                      <ul className="space-y-2 text-[15px] text-ink-muted">
                        {aud.points.map((pt) => (
                          <li key={pt} className="flex items-start gap-2.5">
                            <CheckCircle2
                              className="mt-0.5 h-4 w-4 shrink-0 text-status-ok"
                              aria-hidden="true"
                            />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <Link to={aud.to}>
                        <Button variant="secondary" size="sm">
                          {aud.cta}
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </section>

        {/* Honesty promise */}
        <section className="space-y-5">
          <div>
            <h2 className="font-display text-[clamp(28px,4vw,40px)] leading-tight text-ink">
              Our honesty promise
            </h2>
            <p className="mt-1 max-w-[62ch] text-[17px] text-ink-muted">
              We separate verified evidence from AI estimates — never mixing facts with guesses.
              Sample view from rejection insights:
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="border-2 border-status-ok/60">
              <CardContent className="space-y-2.5">
                <Badge tone="ok">Confirmed · Direct quote</Badge>
                <div className="flex items-start gap-2 rounded-clay-sm bg-status-okSoft/65 p-3.5 text-[15px] text-ink">
                  <Quote className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
                  <p>&ldquo;We moved forward with candidates who had production Docker experience.&rdquo;</p>
                </div>
                <p className="text-[13px] text-ink-muted">Copied verbatim from the email you pasted.</p>
              </CardContent>
            </Card>
            <Card className="border-2 border-dashed border-edge bg-surface/80">
              <CardContent className="space-y-2.5">
                <Badge tone="warn">Possible · AI guess</Badge>
                <p className="rounded-clay-sm bg-status-warnSoft/65 p-3.5 text-[15px] text-ink">
                  SQL is listed as claimed without a linked database project yet. Adding one may help
                  similar roles.
                </p>
                <p className="text-[13px] text-ink-muted">
                  Always marked as a guess — never stated as the recruiter&apos;s reason.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Final call to action */}
        <Card variant="hero" className="text-center">
          <CardContent className="flex flex-col items-center gap-4 px-5 py-8 sm:px-8 sm:py-10">
            <Buddy face="happy" size="sm" />
            <h2 className="font-display text-[clamp(28px,4vw,42px)] leading-tight text-ink">
              Your next opportunity starts with what you can prove.
            </h2>
            <p className="max-w-[50ch] text-[17px] text-ink-muted">
              Build your profile, demonstrate your capabilities, and take one small step today.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link to="/register">
                <Button size="lg">
                  Get started free
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </Button>
              </Link>
              <Link to="/about">
                <Button variant="secondary" size="lg">
                  <Compass className="h-5 w-5" aria-hidden="true" />
                  Explore OpportuneX
                </Button>
              </Link>
            </div>
            <p className="flex items-center gap-1.5 text-[13px] text-ink-muted">
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              No fabricated stats, testimonials, or fake job guarantees.
            </p>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  )
}
