import type { ListCheck } from './check';

export interface ListHistory {
  readAt?: string;
  failedPages: string[];
}

const FAILED_PAGES_TO_WARN = 2;
const KEPT_FAILED_PAGES = 10;

export const EMPTY_HISTORY: ListHistory = { failedPages: [] };

export function recordListCheck(history: ListHistory, check: ListCheck, page: string, now: string): ListHistory {
  if (check === 'read') return { readAt: now, failedPages: [] };
  if (check === 'none' || history.failedPages.includes(page)) return history;
  return { ...history, failedPages: [...history.failedPages, page].slice(-KEPT_FAILED_PAGES) };
}

export const listStoppedWorking = (history: ListHistory) =>
  history.readAt !== undefined && history.failedPages.length >= FAILED_PAGES_TO_WARN;
