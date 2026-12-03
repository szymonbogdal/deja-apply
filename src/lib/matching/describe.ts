import { daysBetween, today, type CalendarDate } from '../dates';
import type { AppSummary, MatchLevel, MatchResult, Status } from './types';

export const MATCH_SYMBOLS: Record<MatchLevel, string> = {
  'same-offer': '✓',
  'not-interested': '✕',
  'likely-same': '?',
  'same-company': '•',
};

const NO_REPLY_AFTER_DAYS = 30;

export function noReplyDays(app: Pick<AppSummary, 'status' | 'appliedAt'>, now = new Date()): number | null {
  if (app.status !== 'applied') return null;
  const days = daysBetween(app.appliedAt, today(now));
  return days > NO_REPLY_AFTER_DAYS ? days : null;
}

interface MatchSummary {
  level: MatchLevel;
  date: CalendarDate;
  title: string;
  company: string;
  status: Status | null;
  otherApps: number;
  noReply: number | null;
}

export function summarizeMatch(result: MatchResult, now = new Date()): MatchSummary {
  const { best, level } = result;
  return {
    level,
    date: best.appliedAt,
    title: best.title,
    company: best.company,
    status: best.status === 'applied' || best.status === 'not-interested' ? null : best.status,
    otherApps: level === 'same-company' ? result.companyApps.length - 1 : 0,
    noReply: level === 'same-offer' ? noReplyDays(best, now) : null,
  };
}
