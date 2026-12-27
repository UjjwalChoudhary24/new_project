import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Building2,
  Compass,
  FileSearch,
  FileText,
  FolderOpen,
  Globe,
  Layers,
  LayoutDashboard,
  Mail,
  Map,
  MessageSquare,
  Scale,
  Server,
  Settings,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  UserCircle,
  Users,
} from 'lucide-react'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
  badge?: string
  phase?: 'P1' | 'P2' | 'P3'
  slice?: string
  description?: string
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const CANDIDATE_NAV_GROUPS: NavGroup[] = [
  {
    label: 'Home',
    items: [{ label: 'Dashboard', to: '/candidate/dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'My profile',
    items: [
      { label: 'Profile', to: '/candidate/profile', icon: UserCircle },
      { label: 'Documents', to: '/candidate/documents', icon: FolderOpen },
      { label: 'Skill proof', to: '/candidate/skill-proof', icon: ShieldCheck },
      { label: 'Sharing', to: '/candidate/sharing', icon: Share2 },
    ],
  },
  {
    label: 'Find jobs',
    items: [
      { label: 'Discovery', to: '/candidate/job-discovery', icon: Globe },
      { label: 'MatchAI', to: '/candidate/matchai', icon: Sparkles },
      { label: 'Job guidance', to: '/candidate/job-guidance', icon: Compass },
    ],
  },
  {
    label: 'Apply',
    items: [
      { label: 'Resume builder', to: '/candidate/resumes', icon: FileText },
      { label: 'Analyzer', to: '/candidate/resume-analyzer', icon: FileSearch },
      { label: 'Applications', to: '/candidate/applications', icon: Briefcase },
    ],
  },
  {
    label: 'Grow',
    items: [
      { label: 'Roadmap', to: '/candidate/roadmap', icon: Map },
      { label: 'Skill gap feedback', to: '/candidate/feedback', icon: MessageSquare },
      { label: 'Rejection insights', to: '/candidate/rejections', icon: AlertTriangle },
    ],
  },
]

export const CANDIDATE_UTILITY_ITEMS: NavItem[] = [
  { label: 'Connect', to: '/connect/feed', icon: Users },
  { label: 'Settings', to: '/candidate/settings', icon: Settings },
]

export const CANDIDATE_NAV_ITEMS: NavItem[] = [
  ...CANDIDATE_NAV_GROUPS.flatMap((g) => g.items),
  ...CANDIDATE_UTILITY_ITEMS,
]

export const CANDIDATE_BOTTOM_NAV: NavItem[] = [
  { label: 'Home', to: '/candidate/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Jobs', to: '/candidate/job-discovery', icon: Globe },
  { label: 'Resumes', to: '/candidate/resumes', icon: FileText },
  { label: 'Profile', to: '/candidate/profile', icon: UserCircle },
]

export const RECRUITER_NAV_ITEMS: NavItem[] = [
  { label: 'Overview', to: '/recruiter/dashboard', icon: LayoutDashboard, end: true },
  { label: 'MatchAI', to: '/recruiter/matchai', icon: Sparkles },
  { label: 'Connect', to: '/connect/feed', icon: Users },
  { label: 'Candidates', to: '/recruiter/candidates', icon: Users },
  { label: 'Job postings', to: '/recruiter/jobs', icon: Briefcase },
  { label: 'Evidence compare', to: '/recruiter/compare', icon: Scale },
  { label: 'Company profile', to: '/recruiter/company', icon: Building2 },
  { label: 'Settings', to: '/recruiter/settings', icon: Settings },
]

export const RECRUITER_BOTTOM_NAV: NavItem[] = [
  { label: 'Home', to: '/recruiter/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Candidates', to: '/recruiter/candidates', icon: Users },
  { label: 'Jobs', to: '/recruiter/jobs', icon: Briefcase },
  { label: 'Compare', to: '/recruiter/compare', icon: Scale },
]

export const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: 'Overview', to: '/admin', icon: Shield, end: true },
  { label: 'System', to: '/admin/system', icon: Server },
  { label: 'MatchAI monitor', to: '/admin/matchai', icon: Sparkles },
  { label: 'Dev progress', to: '/admin/development', icon: Layers },
  { label: 'Users', to: '/admin/users', icon: Users },
  { label: 'Companies', to: '/admin/companies', icon: Building2 },
  { label: 'Jobs', to: '/admin/jobs', icon: Briefcase },
  { label: 'Audit logs', to: '/admin/audit-logs', icon: Activity },
  { label: 'Moderation', to: '/admin/moderation', icon: ShieldAlert },
  { label: 'Email', to: '/admin/email-management', icon: Mail },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
]

export const ADMIN_BOTTOM_NAV: NavItem[] = [
  { label: 'Overview', to: '/admin', icon: Shield, end: true },
  { label: 'System', to: '/admin/system', icon: Server },
  { label: 'Users', to: '/admin/users', icon: Users },
  { label: 'Logs', to: '/admin/audit-logs', icon: Activity },
]

export const NAV_ITEMS = CANDIDATE_NAV_ITEMS
export const BRAND_ICON = Target
