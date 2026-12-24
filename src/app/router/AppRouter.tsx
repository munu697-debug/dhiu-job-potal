import { lazy, Suspense } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { PublicLayout } from '../../components/layout/PublicLayout'
import { HomePage } from '../../pages/HomePage'

import { AuthProvider } from '../../features/auth/AuthProvider'
import { ProtectedRoute } from '../../features/auth/ProtectedRoute'

import { DashboardLayout } from '../../components/dashboard/DashboardLayout'

const OpportunityDirectoryPage = lazy(() => import('../../pages/OpportunityDirectoryPage').then((module) => ({ default: module.OpportunityDirectoryPage })))
const OpportunityDetailPage = lazy(() => import('../../pages/OpportunityDetailPage').then((module) => ({ default: module.OpportunityDetailPage })))
const InstitutionsPage = lazy(() => import('../../pages/InstitutionsPage').then((module) => ({ default: module.InstitutionsPage })))
const AboutPage = lazy(() => import('../../pages/AboutPage').then((module) => ({ default: module.AboutPage })))
const AuthEntryPage = lazy(() => import('../../pages/AuthEntryPage').then((module) => ({ default: module.AuthEntryPage })))
const AccountPage = lazy(() => import('../../pages/AccountPage').then((module) => ({ default: module.AccountPage })))
const AccountRedirect = lazy(() => import('../../pages/AccountPage').then((module) => ({ default: module.AccountRedirect })))
const PasswordPage = lazy(() => import('../../pages/PasswordPage').then((module) => ({ default: module.PasswordPage })))
const AuthCallbackPage = lazy(() => import('../../pages/AuthCallbackPage').then((module) => ({ default: module.AuthCallbackPage })))
const VerificationProfilePage = lazy(() => import('../../pages/VerificationProfilePage').then((module) => ({ default: module.VerificationProfilePage })))
const AdminVerificationsPage = lazy(() => import('../../pages/AdminVerificationsPage').then((module) => ({ default: module.AdminVerificationsPage })))
const AdminLoginPage = lazy(() => import('../../pages/AdminLoginPage').then((module) => ({ default: module.AdminLoginPage })))
const AdminDashboardPage = lazy(() => import('../../pages/AdminDashboardPage').then((module) => ({ default: module.AdminDashboardPage })))
const AdminInstitutionsPage = lazy(() => import('../../pages/AdminInstitutionsPage').then((module) => ({ default: module.AdminInstitutionsPage })))
const AdminOpportunitiesPage = lazy(() => import('../../pages/AdminOpportunitiesPage').then((module) => ({ default: module.AdminOpportunitiesPage })))
const AdminUsersPage = lazy(() => import('../../pages/AdminUsersPage').then((module) => ({ default: module.AdminUsersPage })))
const AdminApplicationsPage = lazy(() => import('../../pages/AdminApplicationsPage').then((module) => ({ default: module.AdminApplicationsPage })))
const AdminNotificationsPage = lazy(() => import('../../pages/AdminNotificationsPage').then((module) => ({ default: module.AdminNotificationsPage })))
const AdminAuditLogsPage = lazy(() => import('../../pages/AdminAuditLogsPage').then((module) => ({ default: module.AdminAuditLogsPage })))
const AdminReportsPage = lazy(() => import('../../pages/AdminReportsPage').then((module) => ({ default: module.AdminReportsPage })))
const AdminSettingsPage = lazy(() => import('../../pages/AdminSettingsPage').then((module) => ({ default: module.AdminSettingsPage })))
const InstitutionDashboardPage = lazy(() => import('../../pages/InstitutionDashboardPage').then((module) => ({ default: module.InstitutionDashboardPage })))
const InstitutionProfilePage = lazy(() => import('../../pages/InstitutionProfilePage').then((module) => ({ default: module.InstitutionProfilePage })))
const InstitutionOpportunitiesPage = lazy(() => import('../../pages/InstitutionOpportunitiesPage').then((module) => ({ default: module.InstitutionOpportunitiesPage })))
const InstitutionOpportunityFormPage = lazy(() => import('../../pages/InstitutionOpportunityFormPage').then((module) => ({ default: module.InstitutionOpportunityFormPage })))
const InstitutionApplicationsPage = lazy(() => import('../../pages/InstitutionApplicationsPage').then((module) => ({ default: module.InstitutionApplicationsPage })))
const MyApplicationsPage = lazy(() => import('../../pages/MyApplicationsPage').then((module) => ({ default: module.MyApplicationsPage })))
const DocumentsPage = lazy(() => import('../../pages/DocumentsPage').then((module) => ({ default: module.DocumentsPage })))
const HudawiProfileStudioPage = lazy(() => import('../../pages/HudawiProfileStudioPage').then((module) => ({ default: module.HudawiProfileStudioPage })))
const TrainingProgrammeApplicationPage = lazy(() => import('../../pages/TrainingProgrammeApplicationPage').then((module) => ({ default: module.TrainingProgrammeApplicationPage })))
const ExchangeApplicationPage = lazy(() => import('../../pages/ExchangeApplicationPage').then((module) => ({ default: module.ExchangeApplicationPage })))
const IdspApplicationPage = lazy(() => import('../../pages/IdspApplicationPage').then((module) => ({ default: module.IdspApplicationPage })))
const NotificationsPage = lazy(() => import('../../pages/NotificationsPage').then((module) => ({ default: module.NotificationsPage })))

function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-display text-3xl font-extrabold text-edu-900">
        Page Not Found
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        The page you are looking for does not exist.
      </p>
      <Link
        to="/"
        className="mt-6 inline-block rounded-full bg-edu-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-edu-700"
      >
        Return Home
      </Link>
    </div>
  )
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AuthProvider>
      <Suspense fallback={<div className="mx-auto max-w-4xl p-10" role="status">Loading page...</div>}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/jobs"
            element={
              <OpportunityDirectoryPage
                opportunityType="job"
                title="Find Jobs"
                subtitle="Teaching, Imamat, academic administration, and community roles for verified Hudawi graduates."
              />
            }
          />
          <Route
            path="/academic-exchange"
            element={
              <OpportunityDirectoryPage
                opportunityType="exchange"
                title="Academic Exchange Programmes"
                subtitle="Partner university exchange tracks for verified DHIU Degree and PG students."
              />
            }
          />
          <Route element={<ProtectedRoute allowed={['hudawi', 'degree_student', 'pg_student', 'institution', 'admin']} requireVerified />}>
          <Route
            path="/training-programme/apply"
            element={<TrainingProgrammeApplicationPage />}
          />
          <Route
            path="/exchange/apply"
            element={<ExchangeApplicationPage />}
          />
          <Route
            path="/idsp/apply"
            element={<IdspApplicationPage />}
          />
          </Route>
          <Route
            path="/programmes"
            element={
              <OpportunityDirectoryPage
                opportunityType="dora"
                title="Programmes"
                subtitle="Training programmes and placements for verified Hudawi and Zahrawiyya graduates."
              />
            }
          />
          <Route
            path="/dora"
            element={
              <OpportunityDirectoryPage
                opportunityType="dora"
                title="IDSEP"
                subtitle="Intra-Departmental Student Programmes for Degree students."
              />
            }
          />
          <Route
            path="/internships"
            element={
              <OpportunityDirectoryPage
                opportunityType="internship"
                title="PG Internships"
                subtitle="Research, editorial, and institutional internship placements for verified PG students."
              />
            }
          />
          <Route path="/opportunities/:slug" element={<OpportunityDetailPage />} />
          <Route path="/institutions" element={<InstitutionsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/login" element={<AuthEntryPage mode="login" />} />
          <Route path="/register" element={<AuthEntryPage mode="register" />} />
          <Route path="/forgot-password" element={<PasswordPage mode="request" />} />
          <Route path="/reset-password" element={<PasswordPage mode="update" />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route element={<ProtectedRoute allowed={['hudawi', 'degree_student', 'pg_student', 'institution', 'admin']} />}>
            <Route path="/account" element={<AccountRedirect />} />
          </Route>
          <Route path="/secure-admin/login" element={<AdminLoginPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route element={<DashboardLayout />}>
          <Route element={<ProtectedRoute allowed={['hudawi']} />}><Route path="/hudawi/dashboard" element={<AccountPage title="Hudawi dashboard" />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} />}><Route path="/hudawi/profile" element={<VerificationProfilePage />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} requireVerified />}><Route path="/hudawi/cv" element={<HudawiProfileStudioPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} requireVerified />}><Route path="/hudawi/jobs" element={<OpportunityDirectoryPage inDashboard opportunityType="job" title="Find Jobs" subtitle="Employment opportunities for verified Hudawi graduates." />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} requireVerified />}><Route path="/hudawi/idsp" element={<IdspApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} requireVerified />}><Route path="/hudawi/exchange" element={<OpportunityDirectoryPage inDashboard opportunityType="exchange" title="Academic Exchange Programmes" subtitle="Partner university exchange tracks for verified DHIU applicants." />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} requireVerified />}><Route path="/hudawi/exchange/apply" element={<ExchangeApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} requireVerified />}><Route path="/hudawi/dora" element={<OpportunityDirectoryPage inDashboard opportunityType="dora" title="Programmes" subtitle="Training programmes for verified Hudawi and Zahrawiyya graduates." />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} requireVerified />}><Route path="/hudawi/training/apply" element={<TrainingProgrammeApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} requireVerified />}><Route path="/hudawi/applications" element={<MyApplicationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} />}><Route path="/hudawi/notifications" element={<NotificationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/dashboard" element={<AccountPage title="UG student dashboard" />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/profile" element={<VerificationProfilePage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} requireVerified />}><Route path="/student/documents" element={<DocumentsPage title="Academic Documents" subtitle="Upload transcripts, certificates, and supporting documents for exchange applications." defaultType="certificate" />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} requireVerified />}><Route path="/student/jobs" element={<OpportunityDirectoryPage inDashboard opportunityType="job" title="Find Jobs" subtitle="Employment opportunities enabled for UG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} requireVerified />}><Route path="/student/idsp" element={<IdspApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} requireVerified />}><Route path="/student/exchange" element={<OpportunityDirectoryPage inDashboard opportunityType="exchange" title="Academic Exchange Programmes" subtitle="Partner university exchange tracks for verified DHIU UG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} requireVerified />}><Route path="/student/exchange/apply" element={<ExchangeApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} requireVerified />}><Route path="/student/dora" element={<OpportunityDirectoryPage inDashboard opportunityType="dora" title="Training Programmes" subtitle="Training programmes enabled for UG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} requireVerified />}><Route path="/student/training/apply" element={<TrainingProgrammeApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} requireVerified />}><Route path="/student/applications" element={<MyApplicationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/notifications" element={<NotificationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/dashboard" element={<AccountPage title="PG student dashboard" />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/profile" element={<VerificationProfilePage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} requireVerified />}><Route path="/pg/cv" element={<HudawiProfileStudioPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} requireVerified />}><Route path="/pg/documents" element={<DocumentsPage title="CV & Certificates" subtitle="Upload and reuse your CVs, transcripts, and certificates across exchange applications." defaultType="cv" />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} requireVerified />}><Route path="/pg/jobs" element={<OpportunityDirectoryPage inDashboard opportunityType="job" title="Find Jobs" subtitle="Employment opportunities enabled for PG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} requireVerified />}><Route path="/pg/idsp" element={<IdspApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} requireVerified />}><Route path="/pg/exchange/apply" element={<ExchangeApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} requireVerified />}><Route path="/pg/dora" element={<OpportunityDirectoryPage inDashboard opportunityType="dora" title="DORA Programmes" subtitle="Dawa, Outreach & Research Advancement placements for verified PG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} requireVerified />}><Route path="/pg/training/apply" element={<TrainingProgrammeApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} requireVerified />}><Route path="/pg/exchange" element={<OpportunityDirectoryPage inDashboard opportunityType="exchange" title="Academic Exchange Programmes" subtitle="Partner university exchange tracks for verified PG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} requireVerified />}><Route path="/pg/internships" element={<OpportunityDirectoryPage inDashboard opportunityType="internship" title="PG Internships" subtitle="Research, editorial, and institutional internship placements for verified PG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} requireVerified />}><Route path="/pg/applications" element={<MyApplicationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/notifications" element={<NotificationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} />}><Route path="/organisation/dashboard" element={<InstitutionDashboardPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} />}><Route path="/organisation/profile" element={<InstitutionProfilePage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} requireVerified />}><Route path="/organisation/opportunities" element={<InstitutionOpportunitiesPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} requireVerified />}><Route path="/organisation/opportunities/create" element={<InstitutionOpportunityFormPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} requireVerified />}><Route path="/organisation/opportunities/:id/edit" element={<InstitutionOpportunityFormPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} requireVerified />}><Route path="/organisation/applications" element={<InstitutionApplicationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} />}><Route path="/organisation/notifications" element={<NotificationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['admin']} />}><Route path="/secure-admin/dashboard" element={<AdminDashboardPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['admin']} />}><Route path="/secure-admin/verifications" element={<AdminVerificationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['admin']} />}><Route path="/secure-admin/users" element={<AdminUsersPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['admin']} />}><Route path="/secure-admin/institutions" element={<AdminInstitutionsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['admin']} />}><Route path="/secure-admin/opportunities" element={<AdminOpportunitiesPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['admin']} />}><Route path="/secure-admin/applications" element={<AdminApplicationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['admin']} />}><Route path="/secure-admin/notifications" element={<AdminNotificationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['admin']} />}><Route path="/secure-admin/reports" element={<AdminReportsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['admin']} />}><Route path="/secure-admin/audit-logs" element={<AdminAuditLogsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['admin']} />}><Route path="/secure-admin/settings" element={<AdminSettingsPage />} /></Route>
        </Route>
      </Routes>
      </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
