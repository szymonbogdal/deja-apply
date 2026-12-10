import { noReplyDays } from '@/lib/matching/describe';
import type { AppSummary, MatchLevel, MatchResult, Status } from '@/lib/matching/types';
import { formatDate, t, tn, type MessageKey } from '@/platform/i18n';

const STATUS_KEYS: Record<Status, MessageKey> = {
  applied: 'statusApplied',
  interview: 'statusInterview',
  task: 'statusTask',
  rejected: 'statusRejected',
  offer: 'statusOffer',
  withdrawn: 'statusWithdrawn',
  'not-interested': 'statusNotInterested',
};

export const statusLabel = (status: Status) => t(STATUS_KEYS[status]);

const LEVEL_KEYS: Record<MatchLevel, MessageKey> = {
  'same-offer': 'matchSameOffer',
  'not-interested': 'matchNotInterested',
  'likely-same': 'matchLikelySame',
  'same-company': 'matchSameCompany',
};

export const matchLabel = (level: MatchLevel) => t(LEVEL_KEYS[level]);

const DETAILS_APPS = 8;

const describeApp = (app: AppSummary) => `${formatDate(app.appliedAt)} · ${app.title} · ${statusLabel(app.status)}`;

export function matchDetails(result: MatchResult): string {
  const lines = [result.viaUrl ? t('matchViaUrl') : t('matchTitleSimilarity', Math.round(result.similarity * 100))];
  if (result.level === 'not-interested') {
    lines.push(t('matchNotInterestedOn', formatDate(result.best.appliedAt), result.best.title));
  }
  if (result.companyApps.length > 0) {
    lines.push('', t('matchCompanyApps', result.best.company));
    lines.push(...result.companyApps.slice(0, DETAILS_APPS).map((app) => `• ${describeApp(app)}`));
    const hidden = result.companyApps.length - DETAILS_APPS;
    if (hidden > 0) lines.push(tn('matchMoreApps', hidden));
  }
  return lines.join('\n');
}

export function matchHeadline(
  result: MatchResult,
  now = new Date(),
): { main: string; sub: string; noReply: number | null } {
  const { best } = result;
  const date = formatDate(best.appliedAt, now);
  const status = best.status === 'applied' || best.status === 'not-interested' ? '' : statusLabel(best.status);
  switch (result.level) {
    case 'same-offer': {
      const noReply = noReplyDays(best, now);
      if (noReply !== null) return { main: t('headlineNoReply', date), sub: tn('daysAgo', noReply), noReply };
      return { main: t('headlineApplied', date), sub: status, noReply };
    }
    case 'not-interested':
      return { main: t('statusNotInterested'), sub: date, noReply: null };
    case 'likely-same':
      return { main: t('headlineLikelySame', date), sub: best.title, noReply: null };
    case 'same-company': {
      const otherApps = result.companyApps.length - 1;
      const more = otherApps > 0 ? tn('headlineMoreApps', otherApps) : '';
      return {
        main: t('headlineSameCompany', best.company, date),
        sub: [best.title, status, more].filter(Boolean).join(' · '),
        noReply: null,
      };
    }
  }
}

export const noReplyHint = (days: number) => tn('noReplyHint', days);
