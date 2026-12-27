import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Quote,
  Target,
  UserCircle,
} from 'lucide-react'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import {
  Badge,
  Buddy,
  Button,
  Card,
  CardContent,
  ClayPath,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Hills,
  SkillPiece,
  StepBubble,
  Textarea,
  type PathStep,
  type SkillClayState,
} from '@/components/ui'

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
  'AWS',
  'Redis',
  'Node.js',
]

const HOW_STEPS: PathStep[] = [
  {
    id: 'analyze',
    label: 'Analyze',
    state: 'done',
    title: 'See what the job really asks for',
    description: 'Paste a job post to sort required and optional skills into clear clay pieces.',
    actionLabel: 'Create free account',
    href: '/register',
  },
  {
    id: 'prove',
    label: 'Prove',
    state: 'now',
    title: 'Back up skills with real work',
    description: 'Link public GitHub or Hugging Face work to turn claimed skills into verified proof.',
    actionLabel: 'Create free account',
    href: '/register',
  },
  {
    id: 'apply',
    label: 'Apply',
    state: 'ahead',
    title: 'Build a clean, honest resume',
    description: 'Export a single-column PDF grounded only in facts from your profile.',
    actionLabel: 'Create free account',
    href: '/register',
  },
  {
    id: 'learn',
    label: 'Learn',
    state: 'ahead',
    title: 'Grow from real feedback',
    description: 'Separate direct rejection quotes from guesses and follow a calm weekly path.',
    actionLabel: 'Create free account',
    href: '/register',
  },
]

const FAQS = [
  {
    q: 'Does OpportuneX invent skills or numbers on my resume?',
    a: 'No. Every bullet stays tied to facts you entered or evidence you linked. Suggestions are always labelled clearly.',
  },
  {
    q: 'Can recruiters see my profile without permission?',
    a: 'Never. Recruiter access only works through time-bound sharing grants you create and can revoke anytime.',
  },
  {
    q: 'How is proof checked?',
    a: 'We read public repositories and models through official GitHub and Hugging Face APIs for signals like READMEs, tests, and manifests.',
  },
]

export function LandingPage() {
  const [sampleJob, setSampleJob] = useState(SAMPLE_JOBS[0].id)
  const [jdText, setJdText] = useState(SAMPLE_JOBS[0].jd)
  const [provenDemo, setProvenDemo] = useState<Set<string>>(() => new Set(['python']))
  const [justFired, setJustFired] = useState<string | null>(null)
  const [selectedStepId, setSelectedStepId] = useState('prove')
  const [legalDialog, setLegalDialog] = useState<'privacy' | 'terms' | 'contact' | null>(null)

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
    <div className="min-h-[100dvh] bg-canvas text-ink">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-line/60 bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 md:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2 text-ink">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-clay-sm bg-clay-sun text-clay-ink shadow-clay-raised">
              <Target className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            </span>
            <span className="font-display truncate text-[20px] font-bold tracking-tight">
              OpportuneX
            </span>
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
                <span className="hidden sm:inline">Create free account</span>
                <span className="sm:hidden">Join free</span>
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Welcome Hero — headline, sentence & button visible at 360×640 without scrolling */}
      <section className="relative overflow-hidden pt-8 sm:pt-14">
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center md:px-6">
          <Buddy face="hello" size="md" bob className="mb-4" />
          <h1 className="font-display text-[clamp(40px,7vw,74px)] leading-[1.06] tracking-tight text-ink">
            Show them what you can do
          </h1>
          <p className="mt-4 max-w-[46ch] text-[17px] leading-[1.5] text-ink-muted sm:text-[20px]">
            Build your resume, prove your skills and find the right job, one small step at a time.
          </p>
          <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row">
            <Link to="/register">
              <Button size="lg">
                Start my journey
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Link>
            <a href="#try-it">
              <Button variant="secondary" size="lg">
                Try a sample job
              </Button>
            </a>
          </div>
        </div>
        <Hills className="mt-8 sm:mt-12" />
      </section>

      <main className="mx-auto max-w-[980px] space-y-20 px-4 py-14 md:px-6">
        {/* Try it demo */}
        <section id="try-it" className="scroll-mt-20">
          <Card variant="hero">
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[clamp(26px,4vw,34px)] leading-tight text-ink">
                    Try it with a sample job
                  </h2>
                  <p className="mt-1 text-[15px] text-ink-muted">
                    Tap any skill piece to fire it with evidence and watch it turn glossy mint.
                  </p>
                </div>
                <Badge tone="warn">Sample data</Badge>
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
                    className={`min-h-[40px] rounded-pill px-4 text-[14px] font-bold transition-all ${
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
                  hint="Runs right here in your browser on sample data."
                />
                <div className="space-y-2">
                  <p className="text-[13px] font-bold text-ink">
                    Skills found (click a piece to toggle proof)
                  </p>
                  <div className="flex min-h-[120px] flex-wrap content-start gap-2.5 rounded-clay-sm border border-edge bg-canvas/55 p-4">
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

        {/* How it works — 4-stone ClayPath */}
        <section className="space-y-5">
          <div className="text-center">
            <h2 className="font-display text-[clamp(28px,4vw,38px)] leading-tight text-ink">
              How it works
            </h2>
            <p className="mt-1 text-[17px] text-ink-muted">
              Four small stones. Tap one to see what happens.
            </p>
          </div>
          <ClayPath
            steps={HOW_STEPS}
            selectedId={selectedStepId}
            onSelect={setSelectedStepId}
          />
          <StepBubble
            title={activeHowStep.title}
            description={activeHowStep.description}
            actionLabel={activeHowStep.actionLabel}
            href={activeHowStep.href}
          />
        </section>

        {/* For candidates | For recruiters */}
        <section className="grid gap-5 md:grid-cols-2">
          <Card>
            <CardContent className="space-y-4">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-clay-sm bg-clay-lavender text-clay-ink shadow-clay-raised">
                <UserCircle className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="font-display text-[25px] text-ink">For candidates</h2>
              <ul className="space-y-2.5 text-[15px] text-ink-muted">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>See your one clear next step instead of a wall of numbers.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>Back up skills with public GitHub and Hugging Face projects.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>Build clean, printable resumes grounded in real facts.</span>
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-clay-sm bg-clay-mint text-clay-ink shadow-clay-raised">
                <Briefcase className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="font-display text-[25px] text-ink">For recruiters</h2>
              <ul className="space-y-2.5 text-[15px] text-ink-muted">
                <li className="flex items-start gap-2.5">
                  <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>See only candidates who explicitly shared access with you.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>Compare verified skill evidence side by side for open roles.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-status-ok" aria-hidden="true" />
                  <span>Access expires automatically and can be revoked anytime.</span>
                </li>
              </ul>
            </CardContent>
          </Card>
        </section>

        {/* Honesty promise */}
        <section className="space-y-5">
          <div>
            <h2 className="font-display text-[clamp(28px,4vw,38px)] leading-tight text-ink">
              Our honesty promise
            </h2>
            <p className="mt-1 max-w-[60ch] text-[17px] text-ink-muted">
              We never mix verified facts with guesses. Sample view from rejection insights:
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

        {/* Questions */}
        <section className="space-y-4">
          <h2 className="font-display text-[clamp(28px,4vw,38px)] leading-tight text-ink">
            Questions
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {FAQS.map((item) => (
              <Card key={item.q}>
                <CardContent className="space-y-2">
                  <h3 className="text-[17px] font-bold text-ink">{item.q}</h3>
                  <p className="text-[15px] leading-[1.5] text-ink-muted">{item.a}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Final call to action */}
        <Card variant="hero" className="text-center">
          <CardContent className="flex flex-col items-center gap-4 py-10">
            <Buddy face="happy" size="sm" />
            <h2 className="font-display text-[clamp(28px,4vw,40px)] leading-tight text-ink">
              Ready for your first step?
            </h2>
            <p className="max-w-[46ch] text-[17px] text-ink-muted">
              It takes a few minutes to set up your path and check a job description.
            </p>
            <Link to="/register">
              <Button size="lg">
                Start my journey
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </main>

      <footer className="border-t border-line/70 bg-surface/70">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-6 text-[14px] text-ink-muted sm:flex-row md:px-6">
          <p className="font-display font-bold text-ink">OpportuneX</p>
          <nav className="flex items-center gap-6" aria-label="Footer links">
            <button type="button" onClick={() => setLegalDialog('privacy')} className="hover:text-ink hover:underline">
              Privacy
            </button>
            <button type="button" onClick={() => setLegalDialog('terms')} className="hover:text-ink hover:underline">
              Terms
            </button>
            <button type="button" onClick={() => setLegalDialog('contact')} className="hover:text-ink hover:underline">
              Contact
            </button>
          </nav>
        </div>
      </footer>

      <Dialog open={legalDialog !== null} onOpenChange={(open) => !open && setLegalDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {legalDialog === 'privacy' ? 'Privacy' : legalDialog === 'terms' ? 'Terms of use' : 'Contact'}
            </DialogTitle>
            <DialogDescription>
              {legalDialog === 'privacy'
                ? 'Your files stay private. Recruiter access only happens through time-bound sharing grants you control, and you can export or permanently delete your account in Settings.'
                : legalDialog === 'terms'
                  ? 'OpportuneX analyzes public job boards and user-submitted text. Automated suggestions are clearly separated from verified facts.'
                  : 'Have a question or feedback? Sign in and reach out through Connect or contact the platform administrator.'}
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </div>
  )
}
