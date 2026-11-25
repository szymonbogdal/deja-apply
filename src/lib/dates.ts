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

/** "12.11.2026" or "12.11"; a day without a year that is still ahead (e.g. "28.12" in January) is last year. */
export function parseMarkerDate(text: string, now = new Date()): CalendarDate | null {
  const m = /(?<![\d.])(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?(?!\.?\d)/.exec(text);
  if (!m) return null;
  const [day, month] = [Number(m[1]), Number(m[2])];
  let year = m[3] ? Number(m[3]) : now.getFullYear();
  if (!m[3] && month * 100 + day > (now.getMonth() + 1) * 100 + now.getDate()) year--;
  return parseCalendarDate(`${pad(year, 4)}-${pad(month)}-${pad(day)}`);
}
