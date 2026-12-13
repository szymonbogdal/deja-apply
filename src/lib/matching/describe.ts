import { daysBetween, today } from '../dates';
import type { AppSummary, MatchLevel } from './types';

export const MATCH_SYMBOLS: Record<MatchLevel, string> = {
  'same-offer': '✓',
  'not-interested': '✕',
  'likely-same': '?',
  'same-company': '•',
};

export const isSavedOffer = (level: MatchLevel | undefined): level is 'same-offer' | 'not-interested' =>
  level === 'same-offer' || level === 'not-interested';

const NO_REPLY_AFTER_DAYS = 30;

export function noReplyDays(app: Pick<AppSummary, 'status' | 'appliedAt'>, now = new Date()): number | null {
  if (app.status !== 'applied') return null;
  const days = daysBetween(app.appliedAt, today(now));
  return days > NO_REPLY_AFTER_DAYS ? days : null;
}
