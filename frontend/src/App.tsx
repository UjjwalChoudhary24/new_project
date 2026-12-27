import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/context/AuthContext'
import { ThemeProvider } from '@/context/ThemeContext'
import { queryClient } from '@/lib/queryClient'
import { ProtectedRoute, RoleHomeRedirect } from '@/components/auth/ProtectedRoute'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { CandidateLayout } from '@/components/layout/CandidateLayout'
import { ConnectRoleLayout } from '@/components/layout/ConnectRoleLayout'
import { RecruiterLayout } from '@/components/layout/RecruiterLayout'
import { SmoothScrollProvider } from '@/components/layout/SmoothScrollProvider'
import { Skeleton } from '@/components/ui/Skeleton'
import { ToastProvider } from '@/components/ui/Toast'
import { TooltipProvider } from '@/components/ui/Tooltip'

const LandingPage = lazy(() =>
  import('@/pages/LandingPage').then((m) => ({ default: m.LandingPage })),
)
const AboutPage = lazy(() =>
  import('@/pages/public/PlatformPages').then((m) => ({ default: m.AboutPage })),
)
const FeaturesPage = lazy(() =>
  import('@/pages/public/PlatformPages').then((m) => ({ default: m.FeaturesPage })),
)
const ForCandidatesPage = lazy(() =>
  import('@/pages/public/PlatformPages').then((m) => ({ default: m.ForCandidatesPage })),
)
const ForRecruitersPage = lazy(() =>
  import('@/pages/public/PlatformPages').then((m) => ({ default: m.ForRecruitersPage })),
)
const HowItWorksPage = lazy(() =>
  import('@/pages/public/PlatformPages').then((m) => ({ default: m.HowItWorksPage })),
)
const EvidencePassportPage = lazy(() =>
  import('@/pages/public/PlatformPages').then((m) => ({ default: m.EvidencePassportPage })),
)
const MatchAIPublicPage = lazy(() =>
  import('@/pages/public/PlatformPages').then((m) => ({ default: m.MatchAIPublicPage })),
)
const CareerRoadmapPublicPage = lazy(() =>
  import('@/pages/public/PlatformPages').then((m) => ({ default: m.CareerRoadmapPublicPage })),
)
const TeamPage = lazy(() =>
  import('@/pages/public/CompanyPages').then((m) => ({ default: m.TeamPage })),
)
const PricingPage = lazy(() =>
  import('@/pages/public/CompanyPages').then((m) => ({ default: m.PricingPage })),
)
const FaqPage = lazy(() =>
  import('@/pages/public/CompanyPages').then((m) => ({ default: m.FaqPage })),
)
const ContactPage = lazy(() =>
  import('@/pages/public/CompanyPages').then((m) => ({ default: m.ContactPage })),
)
const LegalPage = lazy(() =>
  import('@/pages/public/CompanyPages').then((m) => ({ default: m.LegalPage })),
)
const AuthPage = lazy(() => import('@/pages/AuthPage').then((m) => ({ default: m.AuthPage })))
const AdminPage = lazy(() => import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })))
const ConnectModerationAdminPage = lazy(() =>
  import('@/pages/ConnectModerationAdminPage').then((m) => ({
    default: m.ConnectModerationAdminPage,
  })),
)
const ConnectPage = lazy(() =>
  import('@/pages/ConnectPage').then((m) => ({ default: m.ConnectPage })),
)
const ApplicationsPage = lazy(() =>
  import('@/pages/ApplicationsPage').then((m) => ({ default: m.ApplicationsPage })),
)
const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const DocumentsPage = lazy(() =>
  import('@/pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })),
)
const JobDiscoveryPage = lazy(() =>
  import('@/pages/JobDiscoveryPage').then((m) => ({ default: m.JobDiscoveryPage })),
)
const JobGuidancePage = lazy(() =>
  import('@/pages/JobGuidancePage').then((m) => ({ default: m.JobGuidancePage })),
)
const MatchAIAdminPage = lazy(() =>
  import('@/pages/MatchAIAdminPage').then((m) => ({ default: m.MatchAIAdminPage })),
)
const MatchAICandidatePage = lazy(() =>
  import('@/pages/MatchAICandidatePage').then((m) => ({ default: m.MatchAICandidatePage })),
)
const MatchAIRecruiterPage = lazy(() =>
  import('@/pages/MatchAIRecruiterPage').then((m) => ({ default: m.MatchAIRecruiterPage })),
)
const NotifyAdminPage = lazy(() =>
  import('@/pages/NotifyAdminPage').then((m) => ({ default: m.NotifyAdminPage })),
)
const NotifySettingsPage = lazy(() =>
  import('@/pages/NotifySettingsPage').then((m) => ({ default: m.NotifySettingsPage })),
)
const ProfilePage = lazy(() =>
  import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)
const RecruiterPage = lazy(() =>
  import('@/pages/RecruiterPage').then((m) => ({ default: m.RecruiterPage })),
)
const RejectionsPage = lazy(() =>
  import('@/pages/RejectionsPage').then((m) => ({ default: m.RejectionsPage })),
)
const ResumeAnalyzerPage = lazy(() =>
  import('@/pages/ResumeAnalyzerPage').then((m) => ({ default: m.ResumeAnalyzerPage })),
)
const ResumeBuilderPage = lazy(() =>
  import('@/pages/ResumeBuilderPage').then((m) => ({ default: m.ResumeBuilderPage })),
)
const RoadmapPage = lazy(() =>
  import('@/pages/RoadmapPage').then((m) => ({ default: m.RoadmapPage })),
)
const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)
const SkillProofPage = lazy(() =>
  import('@/pages/SkillProofPage').then((m) => ({ default: m.SkillProofPage })),
)

function RouteFallback() {
  return (
    <div className="space-y-4 p-4 sm:p-6">
      <Skeleton className="h-8 w-48 rounded-lg" />
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-44 w-full rounded-xl" />
    </div>
  )
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider delayDuration={250}>
          <ToastProvider>
            <AuthProvider>
              <BrowserRouter>
                <SmoothScrollProvider>
                  <Suspense fallback={<RouteFallback />}>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/features" element={<FeaturesPage />} />
                <Route path="/candidates" element={<ForCandidatesPage />} />
                <Route path="/recruiters" element={<ForRecruitersPage />} />
                <Route path="/how-it-works" element={<HowItWorksPage />} />
                <Route path="/evidence-passport" element={<EvidencePassportPage />} />
                <Route path="/matchai" element={<MatchAIPublicPage />} />
                <Route path="/career-roadmap" element={<CareerRoadmapPublicPage />} />
                <Route path="/team" element={<TeamPage />} />
                <Route path="/pricing" element={<PricingPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/privacy" element={<LegalPage doc="privacy" />} />
                <Route path="/terms" element={<LegalPage doc="terms" />} />
                <Route path="/cookies" element={<LegalPage doc="cookies" />} />
                <Route path="/safety" element={<LegalPage doc="safety" />} />
                <Route path="/login" element={<AuthPage mode="login" />} />
                <Route path="/register" element={<AuthPage mode="register" />} />

                {/* Candidate Workspace (Role-Restricted) */}
                <Route
                  path="/candidate"
                  element={
                    <ProtectedRoute allowedRoles={['candidate']}>
                      <CandidateLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Navigate to="/candidate/dashboard" replace />} />
                  <Route path="dashboard" element={<DashboardPage />} />
                  <Route path="matchai" element={<MatchAICandidatePage defaultTab="matches" />} />
                  <Route path="feedback" element={<MatchAICandidatePage defaultTab="feedback" />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="documents" element={<DocumentsPage />} />
                  <Route path="job-guidance" element={<JobGuidancePage />} />
                  <Route path="job-discovery" element={<JobDiscoveryPage />} />
                  <Route path="resumes" element={<ResumeBuilderPage />} />
                  <Route path="resume-analyzer" element={<ResumeAnalyzerPage />} />
                  <Route path="skill-proof" element={<SkillProofPage />} />
                  <Route path="applications" element={<ApplicationsPage />} />
                  <Route path="rejections" element={<RejectionsPage />} />
                  <Route path="roadmap" element={<RoadmapPage />} />
                  <Route path="sharing" element={<RecruiterPage section="sharing" />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="settings/notifications" element={<NotifySettingsPage />} />
                </Route>

                {/* Recruiter Workspace (Role-Restricted) */}
                <Route
                  path="/recruiter"
                  element={
                    <ProtectedRoute allowedRoles={['recruiter']}>
                      <RecruiterLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Navigate to="/recruiter/dashboard" replace />} />
                  <Route path="dashboard" element={<RecruiterPage section="dashboard" />} />
                  <Route path="matchai" element={<MatchAIRecruiterPage />} />
                  <Route path="candidates" element={<RecruiterPage section="candidates" />} />
                  <Route path="jobs" element={<RecruiterPage section="jobs" />} />
                  <Route path="compare" element={<RecruiterPage section="compare" />} />
                  <Route path="company" element={<RecruiterPage section="company" />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="settings/notifications" element={<NotifySettingsPage />} />
                </Route>

                {/* Admin Workspace (Role-Restricted) */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<AdminPage section="overview" />} />
                  <Route path="system" element={<AdminPage section="system" />} />
                  <Route path="matchai" element={<MatchAIAdminPage />} />
                  <Route path="development" element={<AdminPage section="development" />} />
                  <Route path="users" element={<AdminPage section="users" />} />
                  <Route path="companies" element={<AdminPage section="companies" />} />
                  <Route path="jobs" element={<AdminPage section="jobs" />} />
                  <Route path="audit-logs" element={<AdminPage section="audit" />} />
                  <Route path="moderation" element={<ConnectModerationAdminPage />} />
                  <Route path="email" element={<NotifyAdminPage />} />
                  <Route path="email-management" element={<NotifyAdminPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="settings/notifications" element={<NotifySettingsPage />} />
                </Route>

                {/* OpportuneX Connect (Authenticated Users, Role-Specific Layout) */}
                <Route
                  path="/connect"
                  element={
                    <ProtectedRoute allowedRoles={['candidate', 'recruiter', 'admin']}>
                      <ConnectRoleLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Navigate to="/connect/feed" replace />} />
                  <Route path="feed" element={<ConnectPage section="feed" />} />
                  <Route path="network" element={<ConnectPage section="network" />} />
                  <Route path="requests" element={<ConnectPage section="requests" />} />
                  <Route path="messages" element={<ConnectPage section="messages" />} />
                  <Route path="notifications" element={<ConnectPage section="notifications" />} />
                  <Route path="profile/:id" element={<ConnectPage section="profile" />} />
                </Route>

                {/* Role-Aware Legacy / Convenience Redirects */}
                <Route path="/dashboard" element={<RoleHomeRedirect />} />
                <Route path="/settings" element={<RoleHomeRedirect />} />
                <Route
                  path="/settings/notifications"
                  element={
                    <ProtectedRoute allowedRoles={['candidate', 'recruiter', 'admin']}>
                      <ConnectRoleLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<NotifySettingsPage />} />
                </Route>
                <Route path="/profile" element={<Navigate to="/candidate/profile" replace />} />
                <Route path="/documents" element={<Navigate to="/candidate/documents" replace />} />
                <Route
                  path="/job-guidance"
                  element={<Navigate to="/candidate/job-guidance" replace />}
                />
                <Route
                  path="/job-discovery"
                  element={<Navigate to="/candidate/job-discovery" replace />}
                />
                <Route path="/resumes" element={<Navigate to="/candidate/resumes" replace />} />
                <Route
                  path="/resume-analyzer"
                  element={<Navigate to="/candidate/resume-analyzer" replace />}
                />
                <Route
                  path="/skill-proof"
                  element={<Navigate to="/candidate/skill-proof" replace />}
                />
                <Route
                  path="/applications"
                  element={<Navigate to="/candidate/applications" replace />}
                />
                <Route
                  path="/rejections"
                  element={<Navigate to="/candidate/rejections" replace />}
                />
                <Route path="/roadmap" element={<Navigate to="/candidate/roadmap" replace />} />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
                </SmoothScrollProvider>
              </BrowserRouter>
            </AuthProvider>
          </ToastProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
