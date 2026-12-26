export type AccountRole = 'candidate' | 'recruiter' | 'admin'

export interface User {
  id: string
  email: string
  full_name: string
  account_role: AccountRole
  is_active: boolean
  is_demo: boolean
  email_verified_at?: string | null
  created_at: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  expires_in: number
  user: User
}

export interface SkillItem {
  id: string
  name: string
  normalized_name: string
  category: string
  proficiency: string | null
  years_experience: string | null
  proof_status: string
}

export interface EducationItem {
  id: string
  institution: string
  degree: string
  field_of_study: string | null
  start_date: string | null
  end_date: string | null
  is_current: boolean
  grade_text: string | null
  coursework: string[]
}

export interface ExperienceItem {
  id: string
  experience_type: string
  company: string
  role_title: string
  location: string | null
  start_date: string | null
  end_date: string | null
  is_current: boolean
  technologies: string[]
}

export interface ProjectItem {
  id: string
  title: string
  role: string | null
  description: string | null
  tech_stack: string[]
  repo_url: string | null
  live_url: string | null
}

export interface CertificationItem {
  id: string
  name: string
  issuer: string | null
  issued_date: string | null
  expiry_date: string | null
  credential_id: string | null
  credential_url: string | null
  verification_status: string
}

export interface CandidateProfile {
  id: string
  user_id: string
  headline: string | null
  summary: string | null
  experience_level: string | null
  target_roles: string[]
  location: string | null
  phone: string | null
  linkedin_url: string | null
  github_url: string | null
  portfolio_url: string | null
  completion_score: number
  skills: SkillItem[]
  educations: EducationItem[]
  experiences: ExperienceItem[]
  projects: ProjectItem[]
  certifications: CertificationItem[]
}
