import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Copy,
  Mail,
  MessageSquare,
  ShieldCheck,
  Sparkles,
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
  Input,
  Select,
  Textarea,
  useToast,
} from '@/components/ui'

const TEAM = [
  {
    name: 'Ujjwal Kumar',
    role: 'Co-Founder & Product Development',
    tone: 'bg-clay-lavender',
    initials: 'UK',
    bio: 'Focused on building the vision, product experience, and technical direction behind OpportuneX. Passionate about AI solutions and practical products.',
  },
  {
    name: 'Amit Kumar Prasad',
    role: 'Co-Founder & Development',
    tone: 'bg-clay-mint',
    initials: 'AP',
    bio: 'Contributing to the development and engineering of OpportuneX, turning product ideas into practical technology solutions.',
  },
  {
    name: 'Chandrashekhar Ahirwar',
    role: 'Co-Founder & Development',
    tone: 'bg-clay-sun',
    initials: 'CA',
    bio: 'Contributing to product development, collaboration, and building an intelligent career and recruitment platform.',
  },
]

const FAQS = [
  {
    q: 'What is OpportuneX?',
    a: 'An AI-powered career intelligence and recruitment platform that helps candidates showcase real capabilities and helps recruiters review relevant, authorized evidence.',
  },
  {
    q: 'Who can use OpportuneX?',
    a: 'Students, freshers, job seekers, working professionals, recruiters, companies, and educational institutions can use relevant platform workflows.',
  },
  {
    q: 'Is OpportuneX only a resume builder?',
    a: 'No. It brings together resume tools, skill evidence, job discovery, MatchAI insights, career roadmaps, networking, and recruitment workflows.',
  },
  {
    q: 'What is an Evidence Passport?',
    a: 'A professional skills profile that connects skill claims with supporting projects, certifications, assessments, and other links.',
  },
  {
    q: 'How does MatchAI work?',
    a: 'MatchAI compares job requirements with available candidate information and generates compatibility estimates with clear explanations and gaps.',
  },
  {
    q: 'Does OpportuneX guarantee a job?',
    a: 'No. OpportuneX helps you prepare, discover opportunities, and understand requirements — it cannot guarantee interviews, shortlisting, or employment.',
  },
  {
    q: 'Can recruiters access private candidate information?',
    a: 'Recruiter access is governed by candidate consent and time-bound sharing grants you control and can revoke anytime.',
  },
  {
    q: 'Can I build multiple resumes?',
    a: 'Yes, available resume features depend on your account and enabled platform modules.',
  },
  {
    q: 'Can I track job applications?',
    a: 'Yes. The built-in application tracker lets you organize roles across stages and notice recurring feedback patterns.',
  },
  {
    q: 'Can I improve my skills using OpportuneX?',
    a: 'Yes. Career roadmaps and skill gap insights turn missing requirements into practical learning milestones.',
  },
  {
    q: 'Is OpportuneX free?',
    a: 'Availability of free and planned premium functionality depends on the current rollout stage.',
  },
  {
    q: 'How can I contact the team?',
    a: 'Visit the Contact page to compose an enquiry or reach out once official support channels are published.',
  },
]

export function TeamPage() {
  return (
    <PublicLayout>
      <section className="relative overflow-hidden pt-8 sm:pt-16">
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center sm:px-6">
          <Badge tone="brand" className="mb-4 px-3.5 py-1 text-[13px] font-extrabold">
            Our team
          </Badge>
          <h1 className="font-display text-[clamp(34px,5.6vw,56px)] leading-[1.08] text-ink">
            Meet the team behind OpportuneX.
          </h1>
          <p className="mt-4 max-w-[56ch] text-[17px] text-ink-muted sm:text-[19px]">
            Three minds, one vision: making real skills easier to see and career opportunities more
            meaningful.
          </p>
        </div>
        <Hills className="mt-10 sm:mt-12" />
      </section>

      <div className="mx-auto max-w-[1040px] space-y-10 px-4 pt-10 sm:space-y-12 sm:px-6 sm:pt-12">
        <div className="grid gap-5 md:grid-cols-3">
          {TEAM.map((m) => (
            <Card key={m.name}>
              <CardContent className="space-y-4">
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-clay-md font-display text-[22px] text-clay-ink shadow-clay-raised ${m.tone}`}
                  aria-hidden="true"
                >
                  {m.initials}
                </div>
                <div>
                  <h2 className="font-display text-[23px] text-ink">{m.name}</h2>
                  <p className="text-[14px] font-extrabold text-brand">{m.role}</p>
                </div>
                <p className="text-[14px] leading-relaxed text-ink-muted">{m.bio}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card variant="hero" className="text-center">
          <CardContent className="flex flex-col items-center gap-3 px-5 py-8 sm:px-8 sm:py-9">
            <Users className="h-7 w-7 text-brand" aria-hidden="true" />
            <h2 className="font-display text-[28px] text-ink">Our shared vision</h2>
            <p className="max-w-[58ch] text-[16px] text-ink-muted">
              Talent deserves to be understood beyond a traditional resume. Built with curiosity.
              Driven by innovation. Designed for better opportunities.
            </p>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  )
}

export function PricingPage() {
  const tiers = [
    {
      name: 'Candidate · Free',
      badge: 'Available now',
      tone: 'ok' as const,
      desc: 'Everything you need to start your clay path.',
      features: [
        'Professional profile & completion ring',
        'Structured resume builder & PDF export',
        'Job discovery & requirement insights',
        'Application board & tracking',
        'Basic career roadmap',
      ],
      cta: 'Get started free',
      to: '/register',
    },
    {
      name: 'Candidate · Plus',
      badge: 'Planned',
      tone: 'warn' as const,
      desc: 'Extended intelligence tools as the platform matures.',
      features: [
        'Advanced resume intelligence',
        'Expanded career insights',
        'Interview preparation studio',
        'Extended skill evidence tooling',
        'Deeper career analytics',
      ],
      cta: 'Join free today',
      to: '/register',
    },
    {
      name: 'Recruiter · Pro',
      badge: 'Active workspace',
      tone: 'brand' as const,
      desc: 'Consent-based hiring built around real evidence.',
      features: [
        'Company & recruiter profile',
        'Job postings & management',
        'Consented candidate discovery',
        'MatchAI compatibility insights',
        'Evidence comparison table',
      ],
      cta: 'Start as recruiter',
      to: '/register',
    },
    {
      name: 'Institutions & Enterprise',
      badge: 'By enquiry',
      tone: 'neutral' as const,
      desc: 'Custom setups for campuses and larger hiring teams.',
      features: [
        'Campus hiring readiness support',
        'Organization dashboards',
        'Team collaboration workflows',
        'Custom integrations',
        'Dedicated support options',
      ],
      cta: 'Contact our team',
      to: '/contact',
    },
  ]

  return (
    <PublicLayout>
      <section className="relative overflow-hidden pt-8 sm:pt-16">
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center sm:px-6">
          <Badge tone="brand" className="mb-4 px-3.5 py-1 text-[13px] font-extrabold">
            Pricing
          </Badge>
          <h1 className="font-display text-[clamp(34px,5.6vw,56px)] leading-[1.08] text-ink">
            The right tools for every stage of your career.
          </h1>
          <p className="mt-4 max-w-[56ch] text-[17px] text-ink-muted sm:text-[19px]">
            Final pricing and paid limits will be published before any paid tier launches. No
            hidden charges or surprise upgrades.
          </p>
        </div>
        <Hills className="mt-10 sm:mt-12" />
      </section>

      <div className="mx-auto max-w-[1120px] px-4 pt-10 sm:px-6 sm:pt-12">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {tiers.map((tier) => (
            <Card key={tier.name} className="flex flex-col">
              <CardContent className="flex h-full flex-col justify-between gap-6">
                <div className="space-y-3">
                  <Badge tone={tier.tone}>{tier.badge}</Badge>
                  <h2 className="font-display text-[22px] text-ink">{tier.name}</h2>
                  <p className="text-[14px] text-ink-muted">{tier.desc}</p>
                  <ul className="space-y-2 pt-2 text-[14px] text-ink-muted">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-ok" aria-hidden="true" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <Link to={tier.to}>
                  <Button variant={tier.badge === 'Available now' ? 'primary' : 'secondary'} className="w-full">
                    {tier.cta}
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </PublicLayout>
  )
}

export function FaqPage() {
  return (
    <PublicLayout>
      <section className="relative overflow-hidden pt-8 sm:pt-16">
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center sm:px-6">
          <Badge tone="brand" className="mb-4 px-3.5 py-1 text-[13px] font-extrabold">
            FAQs
          </Badge>
          <h1 className="font-display text-[clamp(34px,5.6vw,56px)] leading-[1.08] text-ink">
            Questions, answered plainly.
          </h1>
          <p className="mt-4 max-w-[54ch] text-[17px] text-ink-muted sm:text-[19px]">
            Straight answers about how OpportuneX handles skills, matching, privacy, and consent.
          </p>
        </div>
        <Hills className="mt-10 sm:mt-12" />
      </section>

      <div className="mx-auto max-w-[820px] space-y-3 px-4 pt-10 sm:px-6 sm:pt-12">
        {FAQS.map((item) => (
          <details
            key={item.q}
            className="group rounded-clay-md bg-surface px-6 py-4 shadow-clay-soft transition-colors open:bg-surface"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-extrabold text-ink">
              <span>{item.q}</span>
              <ChevronDown
                className="h-5 w-5 shrink-0 text-ink-muted transition-transform duration-200 group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">{item.a}</p>
          </details>
        ))}
      </div>
    </PublicLayout>
  )
}

export function ContactPage() {
  const toast = useToast()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [subject, setSubject] = useState('')
  const [roleType, setRoleType] = useState('Candidate')
  const [message, setMessage] = useState('')
  const [drafted, setDrafted] = useState(false)

  const categories = [
    { title: 'General enquiries', text: 'Questions about OpportuneX and how the platform works.', icon: Sparkles },
    { title: 'Technical support', text: 'Account access help and troubleshooting feedback.', icon: ShieldCheck },
    { title: 'Partnerships', text: 'Collaborations for companies, colleges, and communities.', icon: Users },
    { title: 'Feedback & ideas', text: 'Suggestions to make the experience calmer and clearer.', icon: MessageSquare },
  ]

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setDrafted(true)
    toast.info('Message draft ready. Official email delivery will be connected before launch.')
  }

  const handleCopyDraft = async () => {
    const text = `Name: ${name}\nEmail: ${email}\nRole: ${roleType}\nSubject: ${subject}\n\n${message}`
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Message draft copied to clipboard.')
    } catch {
      toast.error('Could not copy automatically. Please select and copy your message.')
    }
  }

  return (
    <PublicLayout>
      <section className="relative overflow-hidden pt-8 sm:pt-16">
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center sm:px-6">
          <Badge tone="brand" className="mb-4 px-3.5 py-1 text-[13px] font-extrabold">
            Contact
          </Badge>
          <Buddy face="hello" size="sm" className="mb-4" />
          <h1 className="font-display text-[clamp(34px,5.6vw,56px)] leading-[1.08] text-ink">
            Let&apos;s connect and build better opportunities.
          </h1>
          <p className="mt-4 max-w-[56ch] text-[17px] text-ink-muted sm:text-[19px]">
            Have a question, suggestion, or partnership idea? Prepare your note below. Official
            support inbox details will be listed here before public launch.
          </p>
        </div>
        <Hills className="mt-10 sm:mt-12" />
      </section>

      <div className="mx-auto grid max-w-[1040px] gap-6 px-4 pt-10 sm:px-6 sm:pt-12 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          {categories.map((c) => {
            const Icon = c.icon
            return (
              <Card key={c.title}>
                <CardContent className="flex items-start gap-3 p-5">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-clay-sm bg-canvas text-brand">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-[16px] font-extrabold text-ink">{c.title}</h2>
                    <p className="text-[14px] text-ink-muted">{c.text}</p>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>

        <Card variant="hero" className="lg:col-span-7">
          <CardContent className="space-y-4">
            <h2 className="font-display text-[26px] text-ink">Send a note</h2>
            {drafted && (
              <div
                role="status"
                className="space-y-2 rounded-clay-sm border border-status-ok/40 bg-status-okSoft p-4 text-[14px] font-bold text-status-ok"
              >
                <p>
                  Draft prepared. Because no public support inbox is connected on this server yet,
                  your note was not sent remotely. You can copy it below or sign in to reach the team
                  via Connect.
                </p>
                <Button variant="secondary" size="sm" onClick={() => void handleCopyDraft()}>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy message draft
                </Button>
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Full name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
                <Input
                  label="Email address"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Subject"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="What is this about?"
                />
                <Select label="I am a" value={roleType} onChange={(e) => setRoleType(e.target.value)}>
                  <option>Candidate</option>
                  <option>Recruiter</option>
                  <option>Company</option>
                  <option>Educational Institution</option>
                  <option>Other</option>
                </Select>
              </div>
              <Textarea
                label="Message"
                required
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share your question or idea..."
              />
              <Button type="submit" size="lg">
                <Mail className="h-4 w-4" aria-hidden="true" />
                Prepare message
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </PublicLayout>
  )
}

type LegalDocKey = 'privacy' | 'terms' | 'cookies' | 'safety'

const LEGAL_DOCS: Record<
  LegalDocKey,
  { title: string; subtitle: string; sections: Array<{ heading: string; body: string }> }
> = {
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How OpportuneX respects candidate ownership, consent, and data deletion.',
    sections: [
      {
        heading: 'Candidate data ownership',
        body: 'You control your profile, documents, resumes, and skill evidence. You can export your structured records or permanently delete your account inside Settings.',
      },
      {
        heading: 'Consent-based recruiter access',
        body: 'Recruiters can only view candidate data through explicit, time-bound sharing grants that you create and can revoke at any moment.',
      },
      {
        heading: 'Evidence source limitations',
        body: 'Public repository and portfolio signals are fetched via official APIs and shown with context. Self-reported skills are never presented as independently verified.',
      },
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Draft overview of responsible platform use prior to final legal review.',
    sections: [
      {
        heading: 'No guaranteed outcomes',
        body: 'OpportuneX supports preparation, discovery, and transparent analysis. It does not guarantee interviews, shortlisting, or employment.',
      },
      {
        heading: 'AI-generated content limitations',
        body: 'Automated suggestions, compatibility estimates, and possible feedback guesses are informational only and must be reviewed by humans.',
      },
      {
        heading: 'No automatic rejection',
        body: 'Compatibility scores must not be used as the sole basis for automatically rejecting any candidate.',
      },
    ],
  },
  cookies: {
    title: 'Cookie Policy',
    subtitle: 'Minimal storage used purely to keep your session and theme working.',
    sections: [
      {
        heading: 'Essential session cookies',
        body: 'Used strictly to keep signed-in sessions secure and prevent unauthorized access.',
      },
      {
        heading: 'Local preferences',
        body: 'Your chosen light/dark theme and headline font preference are stored locally in your browser.',
      },
    ],
  },
  safety: {
    title: 'Safety & Reporting',
    subtitle: 'Fair, responsible AI usage and moderation standards.',
    sections: [
      {
        heading: 'Community moderation',
        body: 'Reported posts or listings inside OpportuneX Connect and job boards can be reviewed by administrators through moderation queues.',
      },
      {
        heading: 'Account safety & deletion',
        body: 'Sessions can be revoked immediately, and accounts can be permanently removed with typed confirmation in Settings.',
      },
    ],
  },
}

export function LegalPage({ doc }: { doc: LegalDocKey }) {
  const data = LEGAL_DOCS[doc]
  return (
    <PublicLayout>
      <section className="relative overflow-hidden pt-8 sm:pt-16">
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center sm:px-6">
          <Badge tone="neutral" className="mb-4 px-3.5 py-1 text-[13px] font-extrabold">
            Trust &amp; Legal
          </Badge>
          <h1 className="font-display text-[clamp(34px,5.6vw,52px)] leading-[1.08] text-ink">
            {data.title}
          </h1>
          <p className="mt-4 max-w-[54ch] text-[17px] text-ink-muted">{data.subtitle}</p>
        </div>
        <Hills className="mt-10 sm:mt-12" />
      </section>

      <div className="mx-auto max-w-[820px] space-y-4 px-4 pt-10 sm:px-6 sm:pt-12">
        <Card className="border-2 border-dashed border-edge bg-surface/80">
          <CardContent className="p-5 text-[14px] text-ink-muted">
            Note: These policies summarize platform safeguards and should undergo formal legal
            review before full public launch.
          </CardContent>
        </Card>
        {data.sections.map((s) => (
          <Card key={s.heading}>
            <CardContent className="space-y-2">
              <h2 className="font-display text-[24px] text-ink">{s.heading}</h2>
              <p className="text-[15px] leading-relaxed text-ink-muted">{s.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </PublicLayout>
  )
}
