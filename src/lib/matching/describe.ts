import type { CalendarDate } from '../dates';
import type { AppSummary, MatchLevel, MatchResult, Status } from './types';

export const STATUS_LABELS: Record<Status, string> = {
  applied: 'Applied',
  interview: 'Interview',
  task: 'Task',
  rejected: 'Rejected',
  offer: 'Offer',
  withdrawn: 'Withdrawn',
  'not-interested': 'Not interested',
};

export const MATCH_LABELS: Record<MatchLevel, string> = {
  'same-offer': 'Already applied to this offer',
  'not-interested': 'Not interested in this offer',
  'likely-same': 'Possibly the same offer',
  'same-company': 'Already applied to this company',
};

export const MATCH_SYMBOLS: Record<MatchLevel, string> = {
  'same-offer': '✓',
  'not-interested': '✕',
  'likely-same': '?',
  'same-company': '•',
};

export const OPEN_OFFER_HINT = 'Click to open the offer you applied to.';
export const OPEN_APPLICATION_HINT = 'Click to change its status or remove it.';

const DETAILS_APPS = 8;

export function formatAppliedDate(date: CalendarDate, now = new Date()): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: year === now.getFullYear() ? undefined : 'numeric',
  });
}

function describeApp(app: AppSummary): string {
  return `${formatAppliedDate(app.appliedAt)} · ${app.title} · ${STATUS_LABELS[app.status]}`;
}

export function matchDetails(result: MatchResult): string {
  const reason = result.viaUrl
    ? 'The same offer address.'
    : `Job title similarity: ${Math.round(result.similarity * 100)}%.`;
  const lines = [reason];
  if (result.level === 'not-interested') {
    lines.push(`Marked as not interested on ${formatAppliedDate(result.best.appliedAt)}: ${result.best.title}`);
  }
  if (result.companyApps.length > 0) {
    lines.push('', `Applications to ${result.best.company}:`);
    lines.push(...result.companyApps.slice(0, DETAILS_APPS).map((app) => `• ${describeApp(app)}`));
    const hidden = result.companyApps.length - DETAILS_APPS;
    if (hidden > 0) lines.push(`…and ${hidden} more`);
  }
  return lines.join('\n');
}
