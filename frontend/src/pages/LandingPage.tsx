import { useMemo, useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Compass,
  FileText,
  Quote,
  ShieldCheck,
  Sparkles,
  Target,
  UserCircle,
} from 'lucide-react'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  SkillPiece,
  Textarea,
  type SkillClayState,
} from '@/components/ui'

interface DemoSkill {
  id: string
  name: string
  evidence: string
  state: SkillClayState
  justFired?: boolean
}

const INITIAL_HERO_SKILLS: DemoSkill[] = [
  { id: 'py', name: 'Python', evidence: 'github.com/you/api-service', state: 'verified' },
  { id: 'sql', name: 'SQL', evidence: 'Linked schema & migrations repo', state: 'claimed' },
  { id: 'fastapi', name: 'FastAPI', evidence: 'OpenAPI endpoints with tests', state: 'claimed' },
  { id: 'docker', name: 'Docker', evidence: 'Add Dockerfile project to prove', state: 'missing' },
]

const SAMPLE_JD = `We are hiring a Junior Backend Engineer experienced in Python, FastAPI, PostgreSQL, SQL, Docker, Git, and REST APIs. Bonus: React, TypeScript, and Redis.`

const KNOWN_SKILLS = [
  'Python',
  'FastAPI',
  'PostgreSQL',
  'SQL',
  'Docker',
  'Git',
  'REST',
  'React',
  'TypeScript',
  'Redis',
  'Kubernetes',
  'AWS',
  'GraphQL',
  'Java',
  'Node.js',
  'Go',
]

const HOW_IT_WORKS = [
  {
    step: '1',
    title: 'Analyze',
    desc: 'Paste a job description. Required and optional skills appear clearly as clay pieces.',
    icon: Compass,
  },
  {
    step: '2',
    title: 'Prove',
    desc: 'Connect public GitHub or Hugging Face work to turn claimed skills into verified proof.',
    icon: ShieldCheck,
  },
  {
    step: '3',
    title: 'Apply',
    desc: 'Build a clean, single-column ATS resume grounded strictly in facts from your profile.',
    icon: FileText,
  },
  {
    step: '4',
    title: 'Learn',
    desc: 'Separate confirmed rejection quotes from possible guesses and follow a weekly roadmap.',
    icon: Sparkles,
  },
]

const FAQS = [
  {
    q: 'Does HireProof AI make up skills or metrics on my resume?',
    a: 'No. Every bullet stays mapped to facts you entered or evidence you linked. Unverified AI suggestions are clearly flagged and never invented as real experience.',
  },
  {
    q: 'Do recruiters see my profile automatically?',
    a: 'Never. Recruiter access only happens through explicit, time-bound sharing grants that you can revoke at any time.',
  },
  {
    q: 'How is skill proof checked?',
    a: 'We read public repositories and model cards through official APIs (GitHub and Hugging Face) for factual signals like READMEs, tests, and dependency files.',
  },
]

export function LandingPage() {
  const [heroSkills, setHeroSkills] = useState<DemoSkill[]>(INITIAL_HERO_SKILLS)
  const [onResume, setOnResume] = useState<string[]>(['py', 'sql'])
  const [dragOver, setDragOver] = useState(false)
  const [jdText, setJdText] = useState(SAMPLE_JD)
  const [legalDialog, setLegalDialog] = useState<'privacy' | 'terms' | 'contact' | null>(null)

  const toggleOnResume = (id: string) => {
    setOnResume((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const fireSkill = (id: string) => {
    setHeroSkills((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              state: s.state === 'verified' ? 'claimed' : 'verified',
              justFired: s.state !== 'verified',
            }
          : s,
      ),
    )
    if (!onResume.includes(id)) {
      setOnResume((prev) => [...prev, id])
    }
  }

  const handleDropOnResume = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    const id = e.dataTransfer.getData('text/plain')
    if (!id) return
    if (!onResume.includes(id)) {
      setOnResume((prev) => [...prev, id])
    }
  }

  const extractedDemo = useMemo(() => {
    const lower = jdText.toLowerCase()
    const found = KNOWN_SKILLS.filter((k) => lower.includes(k.toLowerCase()))
    const have = new Set(['python', 'sql', 'git'])
    const proven = new Set(['python'])
    return found.map((name) => {
      const k = name.toLowerCase()
      const state: SkillClayState = proven.has(k)
        ? 'verified'
        : have.has(k)
          ? 'claimed'
          : 'missing'
      return { name, state }
    })
  }, [jdText])

  return (
    <div className="min-h-[100dvh] bg-canvas text-ink">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-line/70 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 md:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5 text-ink">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-clay-sm bg-brand text-brand-foreground shadow-clay-raised">
              <Target className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="truncate text-base font-bold tracking-tight">HireProof AI</span>
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <Link to="/login" className="hidden sm:inline-flex">
              <Button variant="quiet" size="sm">
                Sign in
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm">
                Create free account
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-20 px-4 py-10 sm:py-16 md:px-6 md:py-20">
        {/* Hero */}
        <section className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <h1 className="font-display text-[39px] leading-[1.08] tracking-tight text-ink sm:text-[52px] lg:text-[61px]">
              Don&apos;t just build a resume.{' '}
              <span className="text-brand">Build a job-ready profile.</span>
            </h1>
            <p className="max-w-[60ch] text-base leading-relaxed text-ink-muted sm:text-[18px]">
              Claims are raw clay. Evidence fires them into proof. See which skills a job needs,
              verify what you know, and apply with honest resumes.
            </p>
            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
              <Link to="/register" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto">
                  Create free account
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <a href="#try-it" className="w-full sm:w-auto">
                <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                  Try the demo below
                </Button>
              </a>
            </div>
            <p className="text-[13px] text-ink-muted">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-brand hover:underline">
                Sign in
              </Link>
            </p>
          </div>

          {/* Interactive clay resume hero */}
          <div className="lg:col-span-6">
            <div className="relative rounded-clay-lg border border-line/60 bg-surface p-5 shadow-clay-raised sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-ink">
                  Interactive sample — drag or tap a piece
                </span>
                <Badge tone="brand">Live demo</Badge>
              </div>

              {/* Clay resume drop target */}
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragOver(true)
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDropOnResume}
                className={`rounded-clay-md border-2 p-5 transition-all ${
                  dragOver
                    ? 'border-brand bg-brand-soft/40 shadow-clay-pressed'
                    : 'border-dashed border-line bg-canvas/70'
                }`}
              >
                <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
                  <div>
                    <p className="text-base font-bold text-ink">Your Job-Ready Profile</p>
                    <p className="text-[13px] text-ink-muted">Drop skill pieces onto this resume</p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-clay-sm bg-brand-soft text-brand shadow-clay-soft">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-4 flex min-h-[76px] flex-wrap items-center gap-2">
                  {onResume.length === 0 ? (
                    <span className="text-[13px] text-ink-muted">
                      Tap or drag any skill piece below to add it here.
                    </span>
                  ) : (
                    heroSkills
                      .filter((s) => onResume.includes(s.id))
                      .map((skill) => (
                        <SkillPiece
                          key={`res-${skill.id}`}
                          name={skill.name}
                          state={skill.state}
                          justVerified={skill.justFired}
                          onClick={() => toggleOnResume(skill.id)}
                        />
                      ))
                  )}
                </div>
              </div>

              {/* Skill tray + fire evidence controls (keyboard & tap accessible) */}
              <div className="mt-4 space-y-2.5">
                <p className="text-[13px] font-semibold text-ink-muted">
                  Skill tray — add to resume or toggle evidence:
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {heroSkills.map((skill) => (
                    <div
                      key={skill.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', skill.id)}
                      className="flex items-center justify-between gap-2 rounded-clay-sm border border-line bg-canvas/50 p-2"
                    >
                      <button
                        type="button"
                        onClick={() => toggleOnResume(skill.id)}
                        className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 rounded-clay-sm"
                        title="Tap to add or remove from resume"
                      >
                        <SkillPiece name={skill.name} state={skill.state} size="sm" />
                      </button>
                      <button
                        type="button"
                        onClick={() => fireSkill(skill.id)}
                        className="min-h-[34px] shrink-0 rounded-clay-sm bg-surface px-2.5 text-[13px] font-semibold text-brand shadow-clay-soft transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                      >
                        {skill.state === 'verified' ? 'Unverify' : 'Prove'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Try it demo */}
        <section id="try-it" className="scroll-mt-20">
          <Card variant="hero">
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[28px] leading-tight text-ink sm:text-[31px]">
                    Try it with a job description
                  </h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    Required skills turn into raw, verified, or missing clay pieces.
                  </p>
                </div>
                <Badge tone="warn">Sample data preview</Badge>
              </div>
              <div className="grid gap-5 lg:grid-cols-2">
                <Textarea
                  label="Paste a job description"
                  rows={5}
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  hint="Runs locally in your browser on fixed sample profile data."
                />
                <div className="flex flex-col gap-2">
                  <p className="text-[13px] font-semibold text-ink">
                    Matched against sample profile (Python verified · SQL, Git claimed)
                  </p>
                  <div className="flex min-h-[120px] flex-wrap content-start gap-2 rounded-clay-sm border border-line bg-canvas/60 p-4">
                    {extractedDemo.length === 0 ? (
                      <span className="text-sm text-ink-muted">
                        Mention skills like Python, SQL, FastAPI, Docker, or React to see pieces.
                      </span>
                    ) : (
                      extractedDemo.map((s) => (
                        <SkillPiece key={s.name} name={s.name} state={s.state} />
                      ))
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* How it works */}
        <section className="space-y-6">
          <h2 className="font-display text-[28px] leading-tight text-ink sm:text-[31px]">
            How it works
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.title}>
                  <CardContent className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-clay-sm bg-brand-soft text-brand">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="font-display text-[28px] leading-none text-line">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-ink">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-ink-muted">{item.desc}</p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </section>

        {/* For candidates | For recruiters */}
        <section className="grid gap-5 md:grid-cols-2">
          <Card variant="standard">
            <CardContent className="space-y-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-clay-sm bg-brand-soft text-brand">
                <UserCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-[20px] font-bold text-ink">For candidates</h2>
              <ul className="space-y-2 text-sm text-ink-muted">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>Spot real skill gaps before you spend hours applying.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>Back up skills with public GitHub and Hugging Face work.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>Export clean ATS-ready PDFs without fabricated bullets.</span>
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card variant="standard">
            <CardContent className="space-y-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-clay-sm bg-status-okSoft text-status-ok">
                <Briefcase className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-[20px] font-bold text-ink">For recruiters</h2>
              <ul className="space-y-2 text-sm text-ink-muted">
                <li className="flex items-start gap-2">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>Review only candidates who explicitly share access with you.</span>
                </li>
                <li className="flex items-start gap-2">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>Compare verified skill evidence side by side for your open roles.</span>
                </li>
                <li className="flex items-start gap-2">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>Access expires automatically and can be revoked anytime.</span>
                </li>
              </ul>
            </CardContent>
          </Card>
        </section>

        {/* Honesty promise */}
        <section className="space-y-5">
          <div>
            <h2 className="font-display text-[28px] leading-tight text-ink sm:text-[31px]">
              Our honesty promise
            </h2>
            <p className="mt-1 max-w-[65ch] text-base text-ink-muted">
              We never mix verified facts with guesses. Here is how rejection insights appear in
              the product:
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="border-2 border-status-ok/60">
              <CardContent className="space-y-2.5">
                <Badge tone="ok">Confirmed · Direct quote</Badge>
                <div className="flex items-start gap-2 rounded-clay-sm bg-status-okSoft/60 p-3 text-sm text-ink">
                  <Quote className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
                  <p>&ldquo;We moved forward with candidates who had production Docker experience.&rdquo;</p>
                </div>
                <p className="text-[13px] text-ink-muted">
                  Copied verbatim from the email you pasted.
                </p>
              </CardContent>
            </Card>
            <Card className="border-2 border-dashed border-status-warn/60 bg-surface/70">
              <CardContent className="space-y-2.5">
                <Badge tone="warn">Possible · AI suggestion</Badge>
                <p className="rounded-clay-sm bg-status-warnSoft/60 p-3 text-sm text-ink">
                  Your profile lists SQL as claimed without a linked database project. Adding one
                  may help similar applications.
                </p>
                <p className="text-[13px] text-ink-muted">
                  Clearly marked as a possibility — never stated as the recruiter&apos;s reason.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* FAQ */}
        <section className="space-y-4">
          <h2 className="font-display text-[28px] leading-tight text-ink sm:text-[31px]">
            Questions
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {FAQS.map((item) => (
              <Card key={item.q}>
                <CardContent className="space-y-2">
                  <h3 className="text-base font-bold text-ink">{item.q}</h3>
                  <p className="text-sm leading-relaxed text-ink-muted">{item.a}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section>
          <Card variant="hero" className="bg-gradient-to-br from-surface to-brand-soft/45">
            <CardContent className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
              <div className="space-y-1.5">
                <h2 className="font-display text-[28px] leading-tight text-ink sm:text-[31px]">
                  Ready to turn claims into proof?
                </h2>
                <p className="text-base text-ink-muted">
                  Create your free account and check your first job description.
                </p>
              </div>
              <Link to="/register" className="w-full shrink-0 sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto">
                  Create free account
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-line bg-surface/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-[13px] text-ink-muted sm:flex-row md:px-6">
          <p className="font-semibold text-ink">HireProof AI</p>
          <nav className="flex items-center gap-5" aria-label="Footer links">
            <button
              type="button"
              onClick={() => setLegalDialog('privacy')}
              className="hover:text-ink hover:underline"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => setLegalDialog('terms')}
              className="hover:text-ink hover:underline"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => setLegalDialog('contact')}
              className="hover:text-ink hover:underline"
            >
              Contact
            </button>
          </nav>
        </div>
      </footer>

      <Dialog open={legalDialog !== null} onOpenChange={(open) => !open && setLegalDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {legalDialog === 'privacy'
                ? 'Privacy'
                : legalDialog === 'terms'
                  ? 'Terms of use'
                  : 'Contact'}
            </DialogTitle>
            <DialogDescription>
              {legalDialog === 'privacy'
                ? 'Your documents stay private. Recruiter access only happens through explicit, time-bound sharing grants you can revoke anytime, and you can export or permanently delete your account in Settings.'
                : legalDialog === 'terms'
                  ? 'HireProof AI analyzes public job boards and user-submitted content. Automated insights are clearly separated from verified facts and do not guarantee hiring outcomes.'
                  : 'Have a question or feedback? Sign in and send a report or message through HireProof Connect, or reach out to the platform administrator.'}
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </div>
  )
}
