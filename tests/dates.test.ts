import { describe, expect, it } from 'vitest';
import { parseCalendarDate, today } from '@/lib/dates';

describe('today', () => {
  it('runs in a time zone ahead of UTC', () => {
    expect(new Date('2026-11-24T23:30:00Z').getTimezoneOffset()).toBe(-60);
  });

  it.each([
    ['2026-11-24T23:30:00Z', '2026-11-25'],
    ['2026-11-24T23:00:00Z', '2026-11-25'],
    ['2026-11-24T22:59:59Z', '2026-11-24'],
    ['2026-12-31T23:15:00Z', '2027-01-01'],
    ['2026-02-28T23:00:00Z', '2026-03-01'],
    ['2028-02-28T23:00:00Z', '2028-02-29'],
    // Summer time: two hours ahead of UTC.
    ['2026-06-30T22:30:00Z', '2026-07-01'],
    ['2026-06-30T21:59:00Z', '2026-06-30'],
    ['2026-01-05T10:00:00Z', '2026-01-05'],
  ])('%s is %s in the local calendar', (instant, expected) => {
    expect(today(new Date(instant))).toBe(expected);
  });

  it('gives a date that parses back to itself', () => {
    const date = today(new Date('2026-03-09T12:00:00Z'));
    expect(parseCalendarDate(date)).toBe(date);
  });
});

describe('parseCalendarDate', () => {
  it.each(['2026-11-24', '2026-01-01', '2026-12-31', '2028-02-29', '2000-02-29', '1999-04-30'])(
    'accepts %s',
    (text) => {
      expect(parseCalendarDate(text)).toBe(text);
    },
  );

  it.each([
    ['day 0', '2026-11-00'],
    ['day 32', '2026-01-32'],
    ['February 29 in a common year', '2026-02-29'],
    ['February 29 in a century year', '1900-02-29'],
    ['February 30', '2028-02-30'],
    ['April 31', '2026-04-31'],
    ['month 0', '2026-00-10'],
    ['month 13', '2026-13-01'],
  ])('rejects a day that does not exist: %s (%s)', (_, text) => {
    expect(parseCalendarDate(text)).toBeNull();
  });

  it.each([
    ['empty', ''],
    ['date with time', '2026-11-24T10:00:00Z'],
    ['date with a space', '2026-11-24 '],
    ['leading space', ' 2026-11-24'],
    ['no padding', '2026-1-5'],
    ['Polish order', '24.11.2026'],
    ['dots', '2026.11.24'],
    ['slashes', '2026/11/24'],
    ['two-digit year', '26-11-24'],
    ['five-digit year', '20261-11-24'],
    ['not a date', 'yesterday'],
    ['non-ASCII digits', '٢٠٢٦-١١-٢٤'],
  ])('rejects a bad format: %s', (_, text) => {
    expect(parseCalendarDate(text)).toBeNull();
  });
});
