export type RegistrationRole = 'hudawi' | 'degree_student' | 'pg_student' | 'institution'
export type AccountRole = RegistrationRole | 'admin'

export interface AccountProfile {
  id: string
  full_name: string
  email: string
  phone: string | null
  account_status: 'active' | 'suspended'
}

export const dashboardPath = (role: AccountRole) => ({
  hudawi: '/hudawi/dashboard',
  degree_student: '/student/dashboard',
  pg_student: '/pg/dashboard',
  institution: '/organisation/dashboard',
  admin: '/secure-admin/dashboard',
})[role]
