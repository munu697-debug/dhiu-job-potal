import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { PublicLayout } from '../../components/layout/PublicLayout'
import { HomePage } from '../../pages/HomePage'
import { OpportunityDirectoryPage } from '../../pages/OpportunityDirectoryPage'
import { OpportunityDetailPage } from '../../pages/OpportunityDetailPage'
import { InstitutionsPage } from '../../pages/InstitutionsPage'
import { AboutPage } from '../../pages/AboutPage'
import { AuthEntryPage } from '../../pages/AuthEntryPage'
import { AuthProvider } from '../../features/auth/AuthProvider'
import { ProtectedRoute } from '../../features/auth/ProtectedRoute'
import { AccountPage, AccountRedirect } from '../../pages/AccountPage'
import { PasswordPage } from '../../pages/PasswordPage'
import { AuthCallbackPage } from '../../pages/AuthCallbackPage'
import { VerificationProfilePage } from '../../pages/VerificationProfilePage'
import { AdminVerificationsPage } from '../../pages/AdminVerificationsPage'
import { AdminLoginPage } from '../../pages/AdminLoginPage'
import { AdminDashboardPage } from '../../pages/AdminDashboardPage'
import { AdminInstitutionsPage } from '../../pages/AdminInstitutionsPage'
import { AdminOpportunitiesPage } from '../../pages/AdminOpportunitiesPage'
import { AdminUsersPage } from '../../pages/AdminUsersPage'
import { AdminApplicationsPage } from '../../pages/AdminApplicationsPage'
import { AdminNotificationsPage } from '../../pages/AdminNotificationsPage'
import { AdminAuditLogsPage } from '../../pages/AdminAuditLogsPage'
import { AdminReportsPage } from '../../pages/AdminReportsPage'
import { AdminSettingsPage } from '../../pages/AdminSettingsPage'
import { InstitutionDashboardPage } from '../../pages/InstitutionDashboardPage'
import { InstitutionProfilePage } from '../../pages/InstitutionProfilePage'
import { InstitutionOpportunitiesPage } from '../../pages/InstitutionOpportunitiesPage'
import { InstitutionOpportunityFormPage } from '../../pages/InstitutionOpportunityFormPage'
import { InstitutionApplicationsPage } from '../../pages/InstitutionApplicationsPage'
import { MyApplicationsPage } from '../../pages/MyApplicationsPage'
import { DocumentsPage } from '../../pages/DocumentsPage'
import { HudawiProfileStudioPage } from '../../pages/HudawiProfileStudioPage'
import { TrainingProgrammeApplicationPage } from '../../pages/TrainingProgrammeApplicationPage'
import { ExchangeApplicationPage } from '../../pages/ExchangeApplicationPage'
import { IdspApplicationPage } from '../../pages/IdspApplicationPage'
import { NotificationsPage } from '../../pages/NotificationsPage'
import { DashboardLayout } from '../../components/dashboard/DashboardLayout'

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
                title="IDSP"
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
          <Route element={<ProtectedRoute allowed={['hudawi']} />}><Route path="/hudawi/cv" element={<HudawiProfileStudioPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} />}><Route path="/hudawi/jobs" element={<OpportunityDirectoryPage inDashboard opportunityType="job" title="Find Jobs" subtitle="Employment opportunities for verified Hudawi graduates." />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} />}><Route path="/hudawi/dora" element={<OpportunityDirectoryPage inDashboard opportunityType="dora" title="Programmes" subtitle="Training programmes for verified Hudawi and Zahrawiyya graduates." />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} />}><Route path="/hudawi/training/apply" element={<TrainingProgrammeApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} />}><Route path="/hudawi/applications" element={<MyApplicationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['hudawi']} />}><Route path="/hudawi/notifications" element={<NotificationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/dashboard" element={<AccountPage title="UG student dashboard" />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/profile" element={<VerificationProfilePage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/documents" element={<DocumentsPage title="Academic Documents" subtitle="Upload transcripts, certificates, and supporting documents for exchange applications." defaultType="certificate" />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/idsp" element={<IdspApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/exchange" element={<OpportunityDirectoryPage inDashboard opportunityType="exchange" title="Academic Exchange Programmes" subtitle="Partner university exchange tracks for verified DHIU UG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/exchange/apply" element={<ExchangeApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/applications" element={<MyApplicationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['degree_student']} />}><Route path="/student/notifications" element={<NotificationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/dashboard" element={<AccountPage title="PG student dashboard" />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/profile" element={<VerificationProfilePage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/documents" element={<DocumentsPage title="CV & Certificates" subtitle="Upload and reuse your CVs, transcripts, and certificates across exchange applications." defaultType="cv" />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/exchange/apply" element={<ExchangeApplicationPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/dora" element={<OpportunityDirectoryPage inDashboard opportunityType="dora" title="DORA Programmes" subtitle="Dawa, Outreach & Research Advancement placements for verified PG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/exchange" element={<OpportunityDirectoryPage inDashboard opportunityType="exchange" title="Academic Exchange Programmes" subtitle="Partner university exchange tracks for verified PG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/internships" element={<OpportunityDirectoryPage inDashboard opportunityType="internship" title="PG Internships" subtitle="Research, editorial, and institutional internship placements for verified PG students." />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/applications" element={<MyApplicationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['pg_student']} />}><Route path="/pg/notifications" element={<NotificationsPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} />}><Route path="/organisation/dashboard" element={<InstitutionDashboardPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} />}><Route path="/organisation/profile" element={<InstitutionProfilePage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} />}><Route path="/organisation/opportunities" element={<InstitutionOpportunitiesPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} />}><Route path="/organisation/opportunities/create" element={<InstitutionOpportunityFormPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} />}><Route path="/organisation/opportunities/:id/edit" element={<InstitutionOpportunityFormPage />} /></Route>
          <Route element={<ProtectedRoute allowed={['institution']} />}><Route path="/organisation/applications" element={<InstitutionApplicationsPage />} /></Route>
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
      </AuthProvider>
    </BrowserRouter>
  )
}
