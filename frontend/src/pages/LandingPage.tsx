import { Link } from 'react-router-dom'
import { ArrowRight, Compass, FileSearch, FileText, ShieldCheck, Target, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { ThemeToggle } from '@/components/layout/ThemeToggle'

const PILLARS = [
  {
    icon: Compass,
    title: 'AI Job Requirement Guidance',
    desc: 'Separate mandatory qualifications from optional recommendations and pinpoint real skill gaps.',
  },
  {
    icon: FileText,
    title: 'Smart Resume Builder',
    desc: 'Build from scratch or tailor an existing resume with ATS-friendly Playwright PDF export — zero fabrication.',
  },
  {
    icon: FileSearch,
    title: 'Honest Resume Analyzer',
    desc: 'Get a transparent HireProof Compatibility Estimate with priority-ordered fixes — never fake ATS claims.',
  },
  {
    icon: ShieldCheck,
    title: 'Skill Proof Engine',
    desc: 'Back up claimed skills with linked GitHub repos, projects, and practical assessments.',
  },
  {
    icon: AlertTriangle,
    title: 'Rejection Intelligence',
    desc: 'Clearly distinguish confirmed rejection reasons (verbatim quotes) from AI-generated possibilities.',
  },
]

export function LandingPage() {
  return (
    <div className="min-h-[100dvh] bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-4 md:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-tight">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand text-brand-foreground">
              <Target className="h-4 w-4" />
            </span>
            <span className="truncate">HireProof AI</span>
          </Link>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Link to="/dashboard">
              <Button size="sm" className="px-2.5 sm:px-3">
                <span className="hidden sm:inline">Open Workspace</span>
                <span className="sm:hidden">Open</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:py-16 md:px-6 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <Badge tone="brand" className="mb-5">
            Career &amp; Resume Intelligence Platform
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl md:text-5xl">
            Don&apos;t Just Build a Resume.
            <br />
            <span className="text-brand">Build a Job-Ready Profile.</span>
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-ink-muted sm:mt-5 sm:text-base">
            Analyze job requirements, identify honest skill gaps, verify evidence behind your skills,
            export ATS-friendly resumes, and learn from rejections — built for students, freshers,
            and professionals.
          </p>
          <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:mt-8 sm:flex-row sm:items-center">
            <Link to="/dashboard" className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto">
                Launch Dashboard
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <a href="#modules" className="w-full sm:w-auto">
              <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                Explore Modules
              </Button>
            </a>
          </div>
        </div>

        <section id="modules" className="mt-12 grid gap-4 sm:mt-16 sm:grid-cols-2 lg:mt-20 lg:grid-cols-3">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon
            return (
              <Card key={pillar.title} className="transition-colors hover:border-brand/40">
                <CardContent className="p-5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h2 className="mt-4 text-sm font-semibold text-ink">{pillar.title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{pillar.desc}</p>
                </CardContent>
              </Card>
            )
          })}
          <Card className="border-dashed bg-subtle/50">
            <CardContent className="flex h-full flex-col justify-between p-5">
              <div>
                <Badge tone="neutral">Trust &amp; Honesty</Badge>
                <h2 className="mt-3 text-sm font-semibold text-ink">Zero Fabrication Guarantee</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                  HireProof AI never invents experience, skills, metrics, or rejection reasons. All
                  AI outputs stay separated from verified facts.
                </p>
              </div>
              <p className="mt-4 text-[11px] font-medium text-ink-faint">
                Evidence-Backed • Role-Based Access
              </p>
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  )
}
