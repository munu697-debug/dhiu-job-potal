import { supabase } from '../lib/supabase/client'
import { PG_DEPARTMENTS } from './unifiedCvOptions'
import type { InstitutionType } from '../types/opportunity'

export interface InstitutionCategoryOption {
  id: string
  label: string
  dbType: InstitutionType
}

export const DEFAULT_INSTITUTION_CATEGORIES: InstitutionCategoryOption[] = [
  { id: 'institute', label: 'Educational Institute', dbType: 'institute' },
  { id: 'mosque', label: 'Mosque', dbType: 'mosque' },
  { id: 'smf', label: 'SMF', dbType: 'smf' },
  { id: 'other', label: 'Other Organisation', dbType: 'other' },
]

export type ProgrammeFormType = 'exchange' | 'idsp' | 'training'

export const IDSP_INSTITUTIONS: string[] = [
  'Darul Huda Central Campus, Chemmad',
  'Darul Huda Nedumangadu Campus',
  'Islahul Uloom Arabic College, Tanur',
  'Sabeelul Hidaya Islamic College, Parappur',
  'Maunathul Islam Arabic College, Ponnani',
  "Darul Hidaya Da'wa College, Manur",
  'MIC Darul Irshad Academy, Uduma',
  'Malik Deenar Islamic Academy, Thalangara',
  'Darul Hasanath Islamic College, Kannadipparamba',
  'Darunnajath Arabic College, Koonanchery',
  'Busthanul Uloom Arabic College, Maniyoor',
  'Darunajath Islamic Complex, Vallapuzha',
  'Manhajurrashad Islamic College, Chelembra',
  'Nahjurrashad Islamic College, Chamakkala',
  "Shaikh Fareed Auliya Da'wa College, Odamala",
  "Darul Uloom Islamic Da'wa College, Thootha",
  'Darul Falah Islamic Academy, Taliparamba',
  'Darul Irfan Islamic Academy, Pandikkad',
  'K.M.O Islamic Academy, Koduvally',
  'Al Hidaya Islamic Academy, Kalamassery',
  'Noorul Hidaya Islamic Academy, Pattambi',
  'Shamsul Huda Islamic Academy, Kuttikkattur',
  'Madinul Uloom Islamic Academy, Arattupuzha',
  'Darulssalam Academy, Velliyode',
  'Daruthaqwa Islamic Academy, Pulikkani',
  'Jabalunnoor Islamic Complex, Perambra',
  'Daru Rahma Arabic College, Kodakkal',
  'Irshadiyya Islamic Complex',
  'Shamsul Ulama Smaraka Islamic Academy',
  "Fathima Zahra Islamic Women's College",
  'Darul Banath Academy, Edappalli',
  'Darul Huda West Bengal Campus',
  'Darunnor Education Center, Kashipatna',
  'Noorul Huda Islamic Academy, Madannoor',
  'Darul Huda Punganur Campus',
  'Darul Huda Assam Off Campus',
  'Darul Huda Hangal Campus',
  'Quvvathul Islam Arabic College, Mumbai',
]

export const IDSP_DEPARTMENTS: string[] = [
  'Fiqh & Usul al-Fiqh',
  'Civilizational Studies',
  'Hadith & Related Sciences',
  'Aqidah & Philosophy',
  'Arabic Language & Literature',
  "Qur'an & Related Sciences",
]

export interface CustomDocumentField {
  id: string
  label: string
  hint: string
  required: boolean
  pdfOnly?: boolean
}

export interface ExchangeFormConfig {
  intakeTerm: string
  deadline: string
  duration: string
  eligibilityNote: string
  benefitsNote: string
  circularText?: string
  upiId?: string
  feeAmount?: string
  showPaymentUpload?: boolean
  universities: string[]
  institutions: string[]
  institutionCategories?: InstitutionCategoryOption[]
  departments: string[]
  customQuestions: { id: string; prompt: string; required: boolean }[]
  customDocuments?: CustomDocumentField[]
}

export const IDSP_DEFAULT_SEMESTERS: string[] = ['2nd Semester', '4th Semester']

export interface IdspFormConfig {
  cycle: string
  openingDate: string
  closingDate: string
  circularUrl: string
  circularText?: string
  upiId?: string
  feeAmount?: string
  showPaymentUpload?: boolean
  departmentListUrl: string
  closedMessage: string
  requirePrevYearMarklist?: boolean
  requirePrevSemMarklist?: boolean
  requireNoc?: boolean
  requireLastSemMarklist?: boolean
  institutions?: string[]
  institutionCategories?: InstitutionCategoryOption[]
  departments?: string[]
  campusDepartments?: Record<string, string[]>
  semesters?: string[]
  customDocuments?: CustomDocumentField[]
}

export interface TrainingProgrammeItem {
  id: string
  title: string
  instructions: string
  circularText?: string
  upiId?: string
  feeAmount?: string
  showPaymentUpload?: boolean
  intakeYear: number
  maxBatch: number
  isOpen: boolean
  customDocuments?: CustomDocumentField[]
}

export interface TrainingFormConfig {
  intakeYear: number
  maxBatch: number
  title: string
  instructions: string
  programmes?: TrainingProgrammeItem[]
}

export interface ProgrammeConfigRecord<T> {
  is_open: boolean
  config: T
}

export const DEFAULT_EXCHANGE_CONFIG: ProgrammeConfigRecord<ExchangeFormConfig> = {
  is_open: true,
  config: {
    intakeTerm: '2027 Academic Term',
    deadline: '',
    duration: '1 Semester',
    eligibilityNote: 'Open to eligible DHIU UG (Sem 2–5) and PG (Sem 2–3) students.',
    benefitsNote: 'As per OGEA & host university exchange circular.',
    circularText: '',
    upiId: '',
    feeAmount: '',
    showPaymentUpload: true,
    universities: [
      'International Islamic University Malaysia (IIUM), Malaysia',
      'Ankara University, Türkiye',
    ],
    institutions: IDSP_INSTITUTIONS,
    departments: PG_DEPARTMENTS,
    customQuestions: [],
    customDocuments: [],
  },
}

export const DEFAULT_IDSP_CONFIG: ProgrammeConfigRecord<IdspFormConfig> = {
  is_open: true,
  config: {
    cycle: '2027 Intake',
    openingDate: '',
    closingDate: '',
    circularUrl: '',
    circularText: '',
    upiId: '',
    feeAmount: '',
    showPaymentUpload: true,
    departmentListUrl: '',
    closedMessage: 'IDSEP applications are currently closed by OGEA.',
    requirePrevYearMarklist: false,
    requirePrevSemMarklist: false,
    requireNoc: false,
    requireLastSemMarklist: false,
    institutions: IDSP_INSTITUTIONS,
    institutionCategories: DEFAULT_INSTITUTION_CATEGORIES,
    departments: IDSP_DEPARTMENTS,
    campusDepartments: {},
    semesters: IDSP_DEFAULT_SEMESTERS,
    customDocuments: [],
  },
}

export const DEFAULT_TRAINING_CONFIG: ProgrammeConfigRecord<TrainingFormConfig> = {
  is_open: true,
  config: {
    intakeYear: 2027,
    maxBatch: 30,
    title: 'One-Year Training Programme — Mohammed VI Institute, Morocco',
    instructions:
      'For eligible DHIU Hudawi and Zahrawiyya graduates. Information submitted may be verified by OGEA.',
    programmes: [
      {
        id: 'morocco-m6',
        title: 'One-Year Training Programme — Mohammed VI Institute, Morocco',
        instructions:
          'For eligible DHIU Hudawi and Zahrawiyya graduates. Information submitted may be verified by OGEA.',
        intakeYear: 2027,
        maxBatch: 30,
        isOpen: true,
      },
    ],
  },
}

export function getTrainingProgrammes(
  rec: ProgrammeConfigRecord<TrainingFormConfig>,
): TrainingProgrammeItem[] {
  if (rec.config.programmes && rec.config.programmes.length > 0) {
    return rec.config.programmes
  }
  return [
    {
      id: 'morocco-m6',
      title: rec.config.title,
      instructions: rec.config.instructions,
      intakeYear: rec.config.intakeYear,
      maxBatch: rec.config.maxBatch,
      isOpen: rec.is_open,
    },
  ]
}

const LOCAL_CONFIG_PREFIX = 'dhiu_programme_config_'
const configRequests = new Map<ProgrammeFormType, Promise<{ is_open: boolean; config: Record<string, unknown> } | null>>()

export async function loadProgrammeConfig<T>(
  type: ProgrammeFormType,
  fallback: ProgrammeConfigRecord<T>,
): Promise<ProgrammeConfigRecord<T>> {
  if (supabase) {
    let request = configRequests.get(type)
    if (!request) {
      const client = supabase
      request = (async () => {
        const { data, error } = await client.from('programme_form_configs')
          .select('is_open,config').eq('programme_type', type).maybeSingle()
        return !error && data ? { is_open: Boolean(data.is_open), config: data.config as Record<string, unknown> } : null
      })()
      configRequests.set(type, request)
      const clear = () => { if (configRequests.get(type) === request) configRequests.delete(type) }
      void request.then(clear, clear)
    }
    const data = await request
    if (data) {
      return {
        is_open: Boolean(data.is_open),
        config: { ...fallback.config, ...(data.config as Partial<T>) },
      }
    }
  }
  try {
    const raw = localStorage.getItem(`${LOCAL_CONFIG_PREFIX}${type}`)
    if (raw) {
      const parsed = JSON.parse(raw) as ProgrammeConfigRecord<T>
      return {
        is_open: Boolean(parsed.is_open),
        config: { ...fallback.config, ...parsed.config },
      }
    }
  } catch {
    // ignore storage errors
  }
  return fallback
}

export async function saveProgrammeConfig<T>(
  type: ProgrammeFormType,
  record: ProgrammeConfigRecord<T>,
): Promise<string | null> {
  configRequests.delete(type)
  try {
    localStorage.setItem(`${LOCAL_CONFIG_PREFIX}${type}`, JSON.stringify(record))
  } catch {
    // ignore storage errors
  }
  if (!supabase) return null
  const { error } = await supabase.from('programme_form_configs').upsert({
    programme_type: type,
    is_open: record.is_open,
    config: record.config as unknown as Record<string, unknown>,
    updated_at: new Date().toISOString(),
  })
  return error ? error.message : null
}
