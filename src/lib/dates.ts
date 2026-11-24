/**
 * A day in the calendar, "YYYY-MM-DD", with no time or time zone. It stays a string so it survives
 * messages, JSON backups and IndexedDB unchanged and sorts chronologically. The brand stops a plain,
 * unvalidated string from being used as a date.
 */
export type CalendarDate = string & { readonly __brand: 'CalendarDate' };
