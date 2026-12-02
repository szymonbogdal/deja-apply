import { describe, expect, it } from 'vitest';
import type { CalendarDate } from '@/lib/dates';
import { noReplyDays } from '@/lib/matching/describe';
import { STATUSES, type Status } from '@/lib/matching/types';

const applied = (appliedAt: string, status: Status = 'applied') => ({ status, appliedAt: appliedAt as CalendarDate });

describe('noReplyDays', () => {
  it.each([
    ['2026-10-31', '2026-12-01T12:00:00', 31],
    ['2026-09-01', '2026-12-01T12:00:00', 91],
    ['2025-12-15', '2026-01-20T09:00:00', 36],
    ['2028-01-30', '2028-03-01T09:00:00', 31],
    // Across the change from summer time: whole days, not 24-hour periods.
    ['2026-10-20', '2026-11-25T09:00:00', 36],
    ['2026-02-20', '2026-03-30T09:00:00', 38],
  ])('applied on %s, at %s: %i days without a reply', (appliedAt, now, days) => {
    expect(noReplyDays(applied(appliedAt), new Date(now))).toBe(days);
  });

  it.each([
    ['exactly 30 days', '2026-11-01', '2026-12-01T12:00:00'],
    ['29 days', '2026-11-02', '2026-12-01T23:59:00'],
    ['today', '2026-12-01', '2026-12-01T08:00:00'],
    ['a date ahead', '2026-12-24', '2026-12-01T08:00:00'],
  ])('is not old yet: %s', (_, appliedAt, now) => {
    expect(noReplyDays(applied(appliedAt), new Date(now))).toBeNull();
  });

  it('counts days of the local calendar, not of UTC', () => {
    // 00:30 on 1 December in Warsaw is still 30 November in UTC.
    expect(noReplyDays(applied('2026-10-31'), new Date('2026-11-30T23:30:00Z'))).toBe(31);
    expect(noReplyDays(applied('2026-11-01'), new Date('2026-12-01T23:30:00Z'))).toBe(31);
    expect(noReplyDays(applied('2026-11-01'), new Date('2026-12-01T22:59:00Z'))).toBeNull();
  });

  it.each(STATUSES.filter((status) => status !== 'applied'))('ignores a status other than applied: %s', (status) => {
    expect(noReplyDays(applied('2025-01-10', status), new Date('2026-12-01T12:00:00'))).toBeNull();
  });
});
