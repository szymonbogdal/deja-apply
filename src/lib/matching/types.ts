import type { CalendarDate } from '../dates';

export const STATUSES = ['applied', 'interview', 'task', 'rejected', 'offer', 'withdrawn', 'not-interested'] as const;

export type Status = (typeof STATUSES)[number];

export const IN_PROGRESS: readonly Status[] = ['applied', 'interview', 'task', 'offer'];
export const IN_TALKS: readonly Status[] = ['interview', 'task'];
export const CLOSED: readonly Status[] = ['rejected', 'withdrawn'];

export type Source = 'manual' | 'portal-marker';

export interface Application {
  id: string;
  company: string;
  companyKey: string;
  title: string;
  titleKey: string;
  status: Status;
  appliedAt: CalendarDate;
  urls: string[];
  source: Source;
  salary?: string;
  notes?: string;
  updatedAt: string;
}

export interface CompanyAlias {
  aliasKey: string;
  canonicalKey: string;
  aliasName?: string;
  canonicalName?: string;
}

export interface OfferData {
  company: string;
  title: string;
  url?: string;
}

export type MatchLevel = 'same-offer' | 'not-interested' | 'likely-same' | 'same-company';

export interface AppSummary {
  id: string;
  company: string;
  title: string;
  status: Status;
  appliedAt: CalendarDate;
  url?: string;
}

export interface MatchResult {
  level: MatchLevel;
  best: AppSummary;
  similarity: number;
  viaUrl: boolean;
  companyApps: AppSummary[];
}
