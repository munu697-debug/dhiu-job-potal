export type SkillProficiency = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert'
export type LanguageLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Native'

export interface SelectedSkill {
  name: string
  category: string
  level: SkillProficiency
}

export interface ExternalQualification {
  id: string
  courseName: string
  institution: string
  status?: string
}

export interface ExperienceEntry {
  id: string
  categories: string[]
  title: string
  organisation: string
  description: string
  duration: string
  link?: string
}

export interface LanguageProficiencyEntry {
  language: string
  reading: LanguageLevel
  writing: LanguageLevel
  speaking: LanguageLevel
  listening: LanguageLevel
}

export interface UnifiedCvProfile {
  personal: {
    fullName: string
    photoDataUrl: string
    address: string
    district: string
    state: string
  }
  professionalSummary: string
  ugCampus: string
  pgDepartment: string
  education: {
    masters: ExternalQualification[]
    bachelors: ExternalQualification[]
    professional: ExternalQualification[]
  }
  skills: SelectedSkill[]
  experiences: ExperienceEntry[]
  languages: LanguageProficiencyEntry[]
  jobPreferences: {
    selectedPositions: string[]
    firstPreference: string
    secondPreference: string
    thirdPreference: string
    preferredInstitutions: string[]
    commitmentYears: string
  }
  updatedAt?: string
}
