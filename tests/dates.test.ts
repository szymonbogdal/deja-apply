import { describe, expect, it } from 'vitest';
import { parseCalendarDate, parseMarkerDate, today } from '@/lib/dates';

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

describe('parseMarkerDate', () => {
  const now = new Date(2026, 10, 25, 12);

  it.each([
    ['Aplikowano 12.11.2026', '2026-11-12'],
    ['Zaaplikowano: 3.2.2025', '2025-02-03'],
    ['Applied 12.11.', '2026-11-12'],
    ['Aplikowano 12.11', '2026-11-12'],
    ['25.11', '2026-11-25'],
    ['Aplikowano 01.01', '2026-01-01'],
    ['29.02.2028', '2028-02-29'],
  ])('%s → %s', (text, expected) => {
    expect(parseMarkerDate(text, now)).toEqual({ date: expected, approximate: false });
  });

  it.each([
    ['tomorrow', '26.11', now, '2025-11-26'],
    ['late December, read in January', '28.12', new Date(2026, 0, 5), '2025-12-28'],
  ])('reads a day after today without a year as last year: %s', (_, text, reference, expected) => {
    expect(parseMarkerDate(text, reference)?.date).toBe(expected);
  });

  it('keeps the year of the day of reading just after midnight', () => {
    expect(parseMarkerDate('01.01', new Date(2027, 0, 1, 0, 5))?.date).toBe('2027-01-01');
  });

  it.each([
    ['no date', 'Zaaplikowano'],
    ['empty', ''],
    ['day 32', '32.01.2026'],
    ['month 13', '12.13.2026'],
    ['a day that does not exist', '31.04.2026'],
    ['February 29 in a common year', '29.02.2026'],
    ['two-digit year', '12.11.26'],
    ['a version number', 'v1.2.3'],
    ['a salary', '12.500 zł'],
    ['a time', '12:30'],
    ['a number without a unit', 'Zaaplikowano 3 temu'],
    ['a unit without "ago"', 'Zaaplikowano 3 dni'],
    ['an unknown unit', '3 sekundy temu'],
    ['"ago" glued to a word', '3 days agony'],
  ])('finds no date in %s', (_, text) => {
    expect(parseMarkerDate(text, now)).toBeNull();
  });

  it.each([
    ['Zaaplikowano: 8 dni temu', '2026-11-17'],
    ['Zaaplikowano 1 dzień temu', '2026-11-24'],
    ['Aplikowano dzień temu', '2026-11-24'],
    ['Applied 3 days ago', '2026-11-22'],
    ['Applied a day ago', '2026-11-24'],
    ['Zaaplikowano 30 dni temu', '2026-10-26'],
    ['Zaaplikowano dzisiaj', '2026-11-25'],
    ['Zaaplikowano dziś', '2026-11-25'],
    ['APPLIED TODAY', '2026-11-25'],
    ['Zaaplikowano wczoraj', '2026-11-24'],
    ['Applied yesterday', '2026-11-24'],
    ['Zaaplikowano przedwczoraj', '2026-11-23'],
    ['Zaaplikowano 3 godziny temu', '2026-11-25'],
    ['Applied 5 hours ago', '2026-11-25'],
    ['Zaaplikowano 20 minut temu', '2026-11-25'],
    ['Applied 1 minute ago', '2026-11-25'],
  ])('%s → %s, exactly', (text, expected) => {
    expect(parseMarkerDate(text, now)).toEqual({ date: expected, approximate: false });
  });

  it.each([
    ['Zaaplikowano tydzień temu', '2026-11-18'],
    ['Zaaplikowano 2 tygodnie temu', '2026-11-11'],
    ['Zaaplikowano 5 tygodni temu', '2026-10-21'],
    ['Applied a week ago', '2026-11-18'],
    ['Applied 3 weeks ago', '2026-11-04'],
    ['Zaaplikowano miesiąc temu', '2026-10-25'],
    ['Zaaplikowano 2 miesiące temu', '2026-09-25'],
    ['Zaaplikowano 6 miesięcy temu', '2026-05-25'],
    ['Applied a month ago', '2026-10-25'],
    ['Applied 11 months ago', '2025-12-25'],
    ['Zaaplikowano rok temu', '2025-11-25'],
    ['Zaaplikowano 2 lata temu', '2024-11-25'],
    ['Applied 1 year ago', '2025-11-25'],
  ])('%s → about %s', (text, expected) => {
    expect(parseMarkerDate(text, now)).toEqual({ date: expected, approximate: true });
  });

  it.each([
    ['an hour ago just after midnight is yesterday', '2 godziny temu', new Date(2026, 10, 25, 1, 0), '2026-11-24'],
    ['days back across the end of a year', '3 dni temu', new Date(2027, 0, 2, 12), '2026-12-30'],
    ['a month back from the 31st ends on the last day', 'miesiąc temu', new Date(2026, 2, 31, 12), '2026-02-28'],
    ['a month back from March in a leap year', 'a month ago', new Date(2028, 2, 30, 12), '2028-02-29'],
    ['a month back across the end of a year', '2 miesiące temu', new Date(2027, 0, 15, 12), '2026-11-15'],
  ])('counts from the local day: %s', (_, text, reference, expected) => {
    expect(parseMarkerDate(text, reference)?.date).toBe(expected);
  });

  it('prefers the date shown over the time since', () => {
    expect(parseMarkerDate('Zaaplikowano 12.11 (2 tygodnie temu)', now)).toEqual({
      date: '2026-11-12',
      approximate: false,
    });
  });
});
