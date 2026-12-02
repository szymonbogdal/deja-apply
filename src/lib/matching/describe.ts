import { daysBetween, today, type CalendarDate } from '../dates';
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

const NO_REPLY_AFTER_DAYS = 30;

export function noReplyDays(app: Pick<AppSummary, 'status' | 'appliedAt'>, now = new Date()): number | null {
  if (app.status !== 'applied') return null;
  const days = daysBetween(app.appliedAt, today(now));
  return days > NO_REPLY_AFTER_DAYS ? days : null;
}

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

interface MatchSummary {
  main: string;
  sub: string;
  noReply: number | null;
}

export function summarizeMatch(result: MatchResult, now = new Date()): MatchSummary {
  const { best } = result;
  const date = formatAppliedDate(best.appliedAt, now);
  const status = best.status === 'applied' || best.status === 'not-interested' ? '' : STATUS_LABELS[best.status];
  const noReply = result.level === 'same-offer' ? noReplyDays(best, now) : null;
  switch (result.level) {
    case 'same-offer':
      if (noReply !== null) return { main: `Applied ${date} · no reply`, sub: `${noReply} days ago`, noReply };
      return { main: `Applied ${date}`, sub: status, noReply };
    case 'not-interested':
      return { main: 'Not interested', sub: date, noReply };
    case 'likely-same':
      return { main: `Possibly applied · ${date}`, sub: best.title, noReply };
    case 'same-company': {
      const more = result.companyApps.length - 1;
      const sub = [best.title, status, more > 0 ? `+${more} more` : ''].filter(Boolean).join(' · ');
      return { main: `Applied to ${best.company} · ${date}`, sub, noReply };
    }
  }
}

export const noReplyHint = (days: number) =>
  `You applied ${days} days ago and got no reply. The offer may have expired and been posted again.`;
