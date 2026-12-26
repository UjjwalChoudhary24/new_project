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

export const CANDIDATE_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/candidate/dashboard', icon: LayoutDashboard, end: true },
  { label: 'MatchAI Jobs', to: '/candidate/matchai', icon: Sparkles },
  { label: 'Skill Gap Feedback', to: '/candidate/feedback', icon: MessageSquare },
  { label: 'HireProof Connect', to: '/connect/feed', icon: Users },
  { label: 'Candidate Profile', to: '/candidate/profile', icon: UserCircle },
  { label: 'Documents', to: '/candidate/documents', icon: FolderOpen },
  { label: 'Job Guidance', to: '/candidate/job-guidance', icon: Compass },
  { label: 'Job Discovery', to: '/candidate/job-discovery', icon: Globe },
  { label: 'Resume Builder', to: '/candidate/resumes', icon: FileText },
  { label: 'Resume Analyzer', to: '/candidate/resume-analyzer', icon: FileSearch },
  { label: 'Skill Proof Engine', to: '/candidate/skill-proof', icon: ShieldCheck },
  { label: 'Applications', to: '/candidate/applications', icon: Briefcase },
  { label: 'Rejection Intelligence', to: '/candidate/rejections', icon: AlertTriangle },
  { label: 'Career Roadmap', to: '/candidate/roadmap', icon: Map },
  { label: 'Consent & Sharing', to: '/candidate/sharing', icon: Share2 },
  { label: 'Settings', to: '/candidate/settings', icon: Settings },
]

export const CANDIDATE_BOTTOM_NAV: NavItem[] = [
  { label: 'Home', to: '/candidate/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Jobs', to: '/candidate/job-discovery', icon: Globe },
  { label: 'Resumes', to: '/candidate/resumes', icon: FileText },
  { label: 'Profile', to: '/candidate/profile', icon: UserCircle },
]

export const RECRUITER_NAV_ITEMS: NavItem[] = [
  { label: 'Recruiter Overview', to: '/recruiter/dashboard', icon: LayoutDashboard, end: true },
  { label: 'MatchAI Engine', to: '/recruiter/matchai', icon: Sparkles },
  { label: 'HireProof Connect', to: '/connect/feed', icon: Users },
  { label: 'Consented Candidates', to: '/recruiter/candidates', icon: Users },
  { label: 'Job Postings', to: '/recruiter/jobs', icon: Briefcase },
  { label: 'Evidence Compare', to: '/recruiter/compare', icon: Scale },
  { label: 'Company Profile', to: '/recruiter/company', icon: Building2 },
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
  { label: 'System & Dev Console', to: '/admin/system', icon: Server },
  { label: 'MatchAI Monitor', to: '/admin/matchai', icon: Sparkles },
  { label: 'Development Progress', to: '/admin/development', icon: Layers },
  { label: 'User Management', to: '/admin/users', icon: Users },
  { label: 'Companies', to: '/admin/companies', icon: Building2 },
  { label: 'Job Listings', to: '/admin/jobs', icon: Briefcase },
  { label: 'Audit Logs', to: '/admin/audit-logs', icon: Activity },
  { label: 'Moderation Queue', to: '/admin/moderation', icon: ShieldAlert },
  { label: 'Email & Notify', to: '/admin/email-management', icon: Mail },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
]

export const ADMIN_BOTTOM_NAV: NavItem[] = [
  { label: 'Overview', to: '/admin', icon: Shield, end: true },
  { label: 'System', to: '/admin/system', icon: Server },
  { label: 'Users', to: '/admin/users', icon: Users },
  { label: 'Logs', to: '/admin/audit-logs', icon: Activity },
]

// Backward-compatible export for any existing test references.
export const NAV_ITEMS = CANDIDATE_NAV_ITEMS
export const BRAND_ICON = Target
