import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Compass,
  FileSearch,
  Globe,
  Heart,
  Layers,
  Lock,
  Map,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserCircle,
  Users,
} from 'lucide-react'
import { PublicLayout } from '@/components/layout/PublicLayout'
import {
  Badge,
  Buddy,
  Button,
  Card,
  CardContent,
  Hills,
  SkillPiece,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui'

function PageHero({
  label,
  title,
  description,
  ctaLabel,
  ctaTo,
  showBuddy = false,
}: {
  label: string
  title: string
  description: string
  ctaLabel?: string
  ctaTo?: string
  showBuddy?: boolean
}) {
  return (
    <section className="relative overflow-hidden pt-8 sm:pt-16">
      <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center sm:px-6">
        <Badge tone="brand" className="mb-4 px-3.5 py-1 text-[13px] font-extrabold">
          {label}
        </Badge>
        {showBuddy && <Buddy face="hello" size="sm" className="mb-4" />}
        <h1 className="font-display text-[clamp(34px,5.6vw,56px)] leading-[1.08] tracking-tight text-ink">
          {title}
        </h1>
        <p className="mt-4 max-w-[58ch] text-[17px] leading-relaxed text-ink-muted sm:text-[19px]">
          {description}
        </p>
        {ctaLabel && ctaTo && (
          <div className="mt-7">
            <Link to={ctaTo}>
              <Button size="lg">
                {ctaLabel}
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        )}
      </div>
      <Hills className="mt-10 sm:mt-12" />
    </section>
  )
}

export function AboutPage() {
  const values = [
    { title: 'Transparency', text: 'Career and hiring insights should be understandable and explainable.', icon: Compass },
    { title: 'Evidence', text: 'Support skill claims with relevant projects, assessments, and experience.', icon: ShieldCheck },
    { title: 'Opportunity', text: 'Make career discovery more accessible to students, freshers, and professionals.', icon: Globe },
    { title: 'Continuous growth', text: 'Career development does not stop once you land a role.', icon: TrendingUp },
    { title: 'Privacy', text: 'People deserve meaningful control over their data and who can view it.', icon: Lock },
    { title: 'Innovation', text: 'Use AI thoughtfully to support clearer decisions and calmer workflows.', icon: Sparkles },
  ]

  return (
    <PublicLayout>
      <PageHero
        label="About us"
        title="We're building a more evidence-driven future of careers."
        description="A person's potential shouldn't be reduced to a resume alone. Skills, projects, practical work, and steady growth deserve equal attention."
        showBuddy
      />
      <div className="mx-auto max-w-[1040px] space-y-10 px-4 pt-10 sm:space-y-14 sm:px-6 sm:pt-12">
        <Card variant="hero">
          <CardContent className="space-y-4">
            <h2 className="font-display text-[30px] text-ink">Why we started OpportuneX</h2>
            <p className="max-w-[70ch] text-[16px] leading-relaxed text-ink-muted">
              The idea began with a simple observation: traditional resumes rarely communicate what
              someone can truly build. Candidates invest time learning skills and shipping projects,
              yet connecting that effort to real roles remains frustrating. Recruiters also struggle
              to evaluate stacks of profiles with little supporting context.
            </p>
            <p className="max-w-[70ch] text-[16px] leading-relaxed text-ink-muted">
              OpportuneX brings profiles, skill evidence, transparent matching, and career growth
              together into one calm, connected workspace.
            </p>
          </CardContent>
        </Card>

        <div className="grid gap-5 md:grid-cols-2">
          <Card>
            <CardContent className="space-y-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-clay-sm bg-clay-lavender text-clay-ink shadow-clay-raised">
                <Target className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="font-display text-[26px] text-ink">Our mission</h2>
              <p className="text-[15px] leading-relaxed text-ink-muted">
                Empower individuals to demonstrate their real capabilities and help organizations
                discover talent through transparent, relevant, evidence-based insights.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-2.5">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-clay-sm bg-clay-mint text-clay-ink shadow-clay-raised">
                <Heart className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="font-display text-[26px] text-ink">Our vision</h2>
              <p className="text-[15px] leading-relaxed text-ink-muted">
                Build a connected career ecosystem where skills are easier to demonstrate,
                opportunities are easier to discover, and professional growth is continuous.
              </p>
            </CardContent>
          </Card>
        </div>

        <section className="space-y-5">
          <h2 className="font-display text-[32px] text-ink">Our core values</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {values.map((v) => {
              const Icon = v.icon
              return (
                <Card key={v.title}>
                  <CardContent className="space-y-2.5">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-clay-sm bg-canvas text-brand">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-[17px] font-extrabold text-ink">{v.title}</h3>
                    <p className="text-[14px] leading-relaxed text-ink-muted">{v.text}</p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </section>
      </div>
    </PublicLayout>
  )
}

export function FeaturesPage() {
  const categories = [
    {
      title: 'Career Profile Management',
      tone: 'bg-clay-lavender',
      icon: UserCircle,
      items: [
        'Professional Profile Builder',
        'Education & Experience Management',
        'Skills & Certifications',
        'Project Portfolio',
        'Profile Completion Tracking',
        'Document Management',
      ],
    },
    {
      title: 'AI Resume Intelligence',
      tone: 'bg-clay-sun',
      icon: FileSearch,
      items: [
        'AI Resume Builder',
        'Resume Analyzer',
        'ATS-Friendly Templates',
        'Job-Specific Customization',
        'Resume Version History',
        'PDF Export',
      ],
    },
    {
      title: 'Skill Evidence & Verification',
      tone: 'bg-clay-mint',
      icon: ShieldCheck,
      items: [
        'Evidence Passport',
        'GitHub Integration',
        'Hugging Face Integration',
        'Portfolio Integration',
        'Skill Evidence Levels',
        'Assessment History',
      ],
    },
    {
      title: 'Job Discovery & Matching',
      tone: 'bg-clay-pink',
      icon: Globe,
      items: [
        'Job Discovery',
        'Job Requirement Analysis',
        'MatchAI Insights',
        'Skill Gap Analysis',
        'Match Explanations',
        'Job Saving & Tracking',
      ],
    },
    {
      title: 'Career Development',
      tone: 'bg-clay-lavender',
      icon: Map,
      items: [
        'Personalized Career Roadmap',
        'Skill Improvement Suggestions',
        'Application Intelligence',
        'Rejection Insights',
        'Weekly Learning Plans',
        'Evidence-Linked Milestones',
      ],
    },
    {
      title: 'Recruitment Intelligence',
      tone: 'bg-clay-mint',
      icon: Briefcase,
      items: [
        'Recruiter Overview',
        'Candidate Discovery',
        'Evidence-Based Reports',
        'Side-by-Side Comparison',
        'Company Profiles',
        'Consent Management',
      ],
    },
    {
      title: 'Professional Networking',
      tone: 'bg-clay-sun',
      icon: Users,
      items: [
        'OpportuneX Connect',
        'Activity Feed',
        'Connections & Requests',
        'Direct Messaging',
        'Interview Invites',
        'Notifications',
      ],
    },
    {
      title: 'Platform Administration',
      tone: 'bg-clay-raw',
      icon: Layers,
      items: [
        'User Management',
        'Company Verification',
        'Job Moderation',
        'Email Management',
        'Audit Logs',
        'System Monitoring',
      ],
    },
  ]

  return (
    <PublicLayout>
      <PageHero
        label="Features"
        title="Explore the OpportuneX ecosystem."
        description="Intelligent tools for profiles, resumes, skill evidence, matching, recruiting, and steady career growth — all under one calm roof."
        ctaLabel="Get started free"
        ctaTo="/register"
      />
      <div className="mx-auto max-w-[1100px] px-4 pt-10 sm:px-6 sm:pt-12">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => {
            const Icon = cat.icon
            return (
              <Card key={cat.title}>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-clay-sm text-clay-ink shadow-clay-raised ${cat.tone}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h2 className="font-display text-[21px] leading-tight text-ink">{cat.title}</h2>
                  </div>
                  <ul className="space-y-2 text-[14px] text-ink-muted">
                    {cat.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-status-ok"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </PublicLayout>
  )
}

export function ForCandidatesPage() {
  const actions = [
    { title: 'Build your professional identity', text: 'Organize education, experience, skills, certifications, and projects in one structured profile.' },
    { title: 'Create better resumes', text: 'Generate job-focused resumes and spot concrete areas worth improving.' },
    { title: 'Showcase your real skills', text: 'Connect public projects, GitHub repositories, certifications, and supporting links.' },
    { title: 'Discover opportunities', text: 'Browse roles and understand clearly how your profile aligns with requirements.' },
    { title: 'Learn from real feedback', text: 'Keep direct quotes separate from AI guesses and track recurring patterns calmly.' },
    { title: 'Grow continuously', text: 'Turn skill gaps into weekly learning plans and measurable milestones.' },
  ]

  return (
    <PublicLayout>
      <PageHero
        label="For candidates"
        title="Build a career profile that goes beyond your resume."
        description="Whether you're a student, fresher, or experienced professional, organize your skills, show your work, and find roles that truly fit."
        ctaLabel="Create your candidate profile"
        ctaTo="/register"
        showBuddy
      />
      <div className="mx-auto max-w-[1040px] space-y-10 px-4 pt-10 sm:space-y-12 sm:px-6 sm:pt-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {actions.map((a) => (
            <Card key={a.title}>
              <CardContent className="space-y-2">
                <h2 className="text-[17px] font-extrabold text-ink">{a.title}</h2>
                <p className="text-[14px] leading-relaxed text-ink-muted">{a.text}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card variant="hero" className="text-center">
          <CardContent className="flex flex-col items-center gap-4 px-5 py-8 sm:px-8 sm:py-10">
            <h2 className="font-display text-[32px] text-ink">Your skills. Your evidence. Your future.</h2>
            <Link to="/register">
              <Button size="lg">
                Start building your profile
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  )
}

export function ForRecruitersPage() {
  const benefits = [
    { title: 'Discover relevant candidates', text: 'Search candidate profiles using skills, experience, and job requirements.' },
    { title: 'Review supporting evidence', text: 'Explore candidate-authorized projects, portfolios, and professional proof.' },
    { title: 'Use MatchAI insights', text: 'See transparent breakdowns of how profiles align with each role.' },
    { title: 'Compare candidates', text: 'Review capabilities and verified evidence side by side without noise.' },
    { title: 'Share feedback', text: 'Send candidates clear, job-related feedback when appropriate.' },
    { title: 'Manage recruitment', text: 'Publish job listings and track consent-based access expiration cleanly.' },
  ]

  return (
    <PublicLayout>
      <PageHero
        label="For recruiters"
        title="Discover talent beyond traditional resumes."
        description="Organize hiring workflows and evaluate job-related candidate information through transparent, consent-based, evidence-supported insights."
        ctaLabel="Get started as a recruiter"
        ctaTo="/register"
      />
      <div className="mx-auto max-w-[1040px] space-y-10 px-4 pt-10 sm:space-y-12 sm:px-6 sm:pt-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {benefits.map((b) => (
            <Card key={b.title}>
              <CardContent className="space-y-2">
                <h2 className="text-[17px] font-extrabold text-ink">{b.title}</h2>
                <p className="text-[14px] leading-relaxed text-ink-muted">{b.text}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card variant="hero" className="text-center">
          <CardContent className="flex flex-col items-center gap-4 px-5 py-8 sm:px-8 sm:py-10">
            <h2 className="font-display text-[32px] text-ink">Make more informed hiring decisions.</h2>
            <Link to="/register">
              <Button size="lg">
                Create recruiter account
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  )
}

export function HowItWorksPage() {
  const [role, setRole] = useState<'candidate' | 'recruiter'>('candidate')
  const candidateSteps = [
    'Register and create your professional profile.',
    'Add education, experience, and skills.',
    'Create a clean, structured resume.',
    'Connect projects and supporting evidence.',
    'Explore roles through MatchAI.',
    'Apply for relevant opportunities.',
    'Receive and reflect on feedback where available.',
    'Improve skills with a weekly roadmap and update your profile.',
  ]
  const recruiterSteps = [
    'Create a recruiter account.',
    'Set up your company profile.',
    'Publish open job opportunities.',
    'Define clear role requirements.',
    'Discover relevant candidates.',
    'Request or review authorized candidate evidence.',
    'Compare job-related capabilities side by side.',
    'Share helpful feedback and manage hiring workflows.',
  ]

  return (
    <PublicLayout>
      <PageHero
        label="How it works"
        title="A connected journey from skills to opportunities."
        description="Switch between the candidate and recruiter flows to see every step clearly."
      />
      <div className="mx-auto max-w-[820px] px-4 pt-10 sm:px-6 sm:pt-12">
        <Tabs value={role} onValueChange={(v) => setRole(v as 'candidate' | 'recruiter')}>
          <div className="flex justify-center">
            <TabsList>
              <TabsTrigger value="candidate">
                <UserCircle className="h-4 w-4" aria-hidden="true" />
                Candidate journey
              </TabsTrigger>
              <TabsTrigger value="recruiter">
                <Briefcase className="h-4 w-4" aria-hidden="true" />
                Recruiter journey
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="candidate" className="mt-6 space-y-3">
            {candidateSteps.map((step, i) => (
              <Card key={step} variant="flat" className="bg-surface/85">
                <CardContent className="flex items-center gap-4 p-4 sm:p-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill bg-clay-sun font-display text-[18px] text-clay-ink shadow-clay-raised tabular-nums">
                    {i + 1}
                  </span>
                  <p className="text-[16px] font-bold text-ink">{step}</p>
                </CardContent>
              </Card>
            ))}
          </TabsContent>
          <TabsContent value="recruiter" className="mt-6 space-y-3">
            {recruiterSteps.map((step, i) => (
              <Card key={step} variant="flat" className="bg-surface/85">
                <CardContent className="flex items-center gap-4 p-4 sm:p-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill bg-clay-mint font-display text-[18px] text-clay-ink shadow-clay-raised tabular-nums">
                    {i + 1}
                  </span>
                  <p className="text-[16px] font-bold text-ink">{step}</p>
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      </div>
    </PublicLayout>
  )
}

export function EvidencePassportPage() {
  const types = [
    'Self-reported skills',
    'Public project evidence',
    'Certification evidence',
    'Practical assessment evidence',
    'Third-party confirmed evidence',
  ]

  return (
    <PublicLayout>
      <PageHero
        label="Evidence Passport"
        title="Your skills have a story. Give them the evidence they deserve."
        description="Connect capabilities with projects, certifications, and supporting links without pretending every self-reported claim is independently verified."
        ctaLabel="Build your Evidence Passport"
        ctaTo="/register"
      />
      <div className="mx-auto max-w-[980px] space-y-8 px-4 pt-10 sm:space-y-10 sm:px-6 sm:pt-12">
        <Card variant="hero">
          <CardContent className="space-y-4">
            <h2 className="font-display text-[26px] text-ink">How proof looks on your shelf</h2>
            <p className="text-[15px] text-ink-muted">
              Only skills backed by real evidence get glossy mint glaze and a check stamp.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <SkillPiece name="Python" state="verified" />
              <SkillPiece name="SQL" state="claimed" />
              <SkillPiece name="Docker" state="missing" />
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {types.map((t) => (
            <Card key={t}>
              <CardContent className="flex items-center gap-3 p-5">
                <BadgeCheck className="h-5 w-5 shrink-0 text-status-ok" aria-hidden="true" />
                <span className="text-[15px] font-bold text-ink">{t}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </PublicLayout>
  )
}

export function MatchAIPublicPage() {
  const features = [
    'Candidate-to-job recommendations',
    'Job-to-candidate recommendations',
    'Requirement-level matching',
    'Skill gap identification',
    'Evidence-based explanations',
    'Alternative role suggestions',
    'What-if matching',
    'Recruiter feedback integration',
  ]

  return (
    <PublicLayout>
      <PageHero
        label="MatchAI"
        title="Better connections between talent and opportunities."
        description="MatchAI compares job requirements against your available profile and evidence to produce clear, explainable compatibility insights."
        ctaLabel="Explore MatchAI"
        ctaTo="/register"
      />
      <div className="mx-auto max-w-[980px] space-y-6 px-4 pt-10 sm:space-y-8 sm:px-6 sm:pt-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <Card key={f}>
              <CardContent className="flex items-start gap-2.5 p-5">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                <span className="text-[14px] font-bold text-ink">{f}</span>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="border-2 border-dashed border-edge bg-surface/85">
          <CardContent className="space-y-2">
            <Badge tone="warn">Transparency statement</Badge>
            <p className="text-[15px] leading-relaxed text-ink-muted">
              MatchAI provides compatibility estimates to support human decision-making. It does
              not guarantee shortlisting, employment, or hiring outcomes, and it does not
              independently make final hiring decisions.
            </p>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  )
}

export function CareerRoadmapPublicPage() {
  const features = [
    'Personalized learning goals',
    'Skill gap identification',
    'Weekly improvement plans',
    'Project-based learning',
    'Progress tracking',
    'Evidence submission',
    'Career milestones',
    'Updated profile insights',
  ]

  return (
    <PublicLayout>
      <PageHero
        label="Career Roadmap"
        title="Turn your career goals into actionable progress."
        description="Spot skill gaps, plan practical mini-projects, and track every milestone at a calm, sustainable pace."
        ctaLabel="Create your career roadmap"
        ctaTo="/register"
        showBuddy
      />
      <div className="mx-auto max-w-[980px] px-4 pt-10 sm:px-6 sm:pt-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <Card key={f}>
              <CardContent className="flex items-start gap-2.5 p-5">
                <Map className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
                <span className="text-[14px] font-bold text-ink">{f}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </PublicLayout>
  )
}
