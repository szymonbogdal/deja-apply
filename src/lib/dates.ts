import { fold } from './matching/normalize';
import { VOCABULARY } from './vocabulary/languages';
import type { DateUnit } from './vocabulary/types';

/**
 * A day in the calendar, "YYYY-MM-DD", with no time or time zone. It stays a string so it survives
 * messages, JSON backups and IndexedDB unchanged and sorts chronologically. The brand stops a plain,
 * unvalidated string from being used as a date.
 */
export type CalendarDate = string & { readonly __brand: 'CalendarDate' };

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** The user's local day: after midnight in Poland, `toISOString()` would still give yesterday. */
export function today(now = new Date()): CalendarDate {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` as CalendarDate;
}

export function parseCalendarDate(text: string): CalendarDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // Date.UTC rolls 2026-02-30 over to March, so a day that does not exist comes back different.
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return text as CalendarDate;
}

export function daysBetween(from: CalendarDate, to: CalendarDate): number {
  const utc = (date: CalendarDate) => {
    const [year, month, day] = date.split('-').map(Number) as [number, number, number];
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** "12.11.2026" or "12.11"; a day without a year that is still ahead (e.g. "28.12" in January) is last year. */
function absoluteDate(text: string, now: Date): CalendarDate | null {
  const m = /(?<![\d.])(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?(?!\.?\d)/.exec(text);
  if (!m) return null;
  const [day, month] = [Number(m[1]), Number(m[2])];
  let year = m[3] ? Number(m[3]) : now.getFullYear();
  if (!m[3] && month * 100 + day > (now.getMonth() + 1) * 100 + now.getDate()) year--;
  return parseCalendarDate(`${pad(year, 4)}-${pad(month)}-${pad(day)}`);
}

interface MarkerDate {
  date: CalendarDate;
  approximate: boolean;
}

const DAYS_BACK = new Map(Object.entries(VOCABULARY.daysBack).map(([word, days]) => [fold(word), days]));

const DATE_UNITS = (Object.entries(VOCABULARY.dateUnits) as [DateUnit, string[]][]).flatMap(([unit, stems]) =>
  stems.map((stem) => ({ stem: fold(stem), unit })),
);

const alternatives = (words: string[]) => words.map(fold).join('|');

const RELATIVE_DATE = new RegExp(
  `(?:^|[^\\p{L}\\d])(\\d+|${alternatives(VOCABULARY.dateOne)})?\\s*(\\p{L}+)\\s+(?:${alternatives(VOCABULARY.dateAgo)})(?![\\p{L}\\d])`,
  'u',
);

const daysBefore = (now: Date, days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);

function monthsBefore(now: Date, months: number): Date {
  const first = new Date(now.getFullYear(), now.getMonth() - months, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(now.getDate(), lastDay));
}

/** Boards round weeks and months ("2 tygodnie temu" may be 14 to 20 days), so those dates are approximate. */
function relativeDate(text: string, now: Date): MarkerDate | null {
  const folded = fold(text);
  for (const [w] of folded.matchAll(/\p{L}+/gu)) {
    const days = DAYS_BACK.get(w);
    if (days !== undefined) return { date: today(daysBefore(now, days)), approximate: false };
  }
  const m = RELATIVE_DATE.exec(folded);
  const unit = m && DATE_UNITS.find(({ stem }) => m[2]!.startsWith(stem))?.unit;
  if (!m || !unit) return null;
  const count = m[1] && /\d/.test(m[1]) ? Number(m[1]) : 1;
  switch (unit) {
    case 'minute':
      return { date: today(new Date(now.getTime() - count * 60_000)), approximate: false };
    case 'hour':
      return { date: today(new Date(now.getTime() - count * 3_600_000)), approximate: false };
    case 'day':
      return { date: today(daysBefore(now, count)), approximate: false };
    case 'week':
      return { date: today(daysBefore(now, count * 7)), approximate: true };
    case 'month':
      return { date: today(monthsBefore(now, count)), approximate: true };
    case 'year':
      return { date: today(monthsBefore(now, count * 12)), approximate: true };
  }
}

const LEADING_DATE = /^\s*(?:(?:\d{1,4}[./-]\d{1,2}(?:[./-]\d{2,4})?\.?|\d{1,2}:\d{2})[\s,]*)+/;

/** "Applied" from "12.10.2026, 10:45 Applied", but not from "25 applied", a count of applicants. */
export const withoutLeadingDate = (text: string) => text.replace(LEADING_DATE, '');

/** The date of the job board's "applied" marker: "12.11", "8 dni temu", "wczoraj", "2 months ago". */
export function parseMarkerDate(text: string, now = new Date()): MarkerDate | null {
  const date = absoluteDate(text, now);
  return date ? { date, approximate: false } : relativeDate(text, now);
}
