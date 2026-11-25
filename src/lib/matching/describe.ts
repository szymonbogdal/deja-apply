import type { CalendarDate } from '../dates';
import type { AppSummary, MatchResult, Status } from './types';

export const STATUS_LABELS: Record<Status, string> = {
  applied: 'Applied',
  interview: 'Interview',
  task: 'Task',
  rejected: 'Rejected',
  offer: 'Offer',
  withdrawn: 'Withdrawn',
};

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
  const apps = result.companyApps.slice(0, DETAILS_APPS).map((app) => `• ${describeApp(app)}`);
  const hidden = result.companyApps.length - DETAILS_APPS;
  if (hidden > 0) apps.push(`…and ${hidden} more`);
  return [reason, '', `Applications to ${result.best.company}:`, ...apps].join('\n');
}
