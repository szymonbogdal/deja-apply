export type DateUnit = 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';

export type Seniority = 'intern' | 'junior' | 'mid' | 'senior' | 'lead';

export interface Vocabulary {
  applyButtons: string[];
  appliedMarkers: string[];
  jobStems: string[];
  jobWords: string[];
  places: string[];
  daysBack: Record<string, number>;
  dateUnits: Record<DateUnit, string[]>;
  dateAgo: string[];
  dateOne: string[];
  seniority: Record<Seniority, string[]>;
  legalForms: string[];
  legalFormsAtEnd: string[];
  allGenders: string[];
}
