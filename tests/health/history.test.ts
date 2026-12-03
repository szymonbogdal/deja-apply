import { describe, expect, it } from 'vitest';
import type { ListCheck } from '@/lib/health/check';
import { EMPTY_HISTORY, listStoppedWorking, recordListCheck, type ListHistory } from '@/lib/health/history';

const replay = (visits: [ListCheck, string][], from: ListHistory = EMPTY_HISTORY) =>
  visits.reduce(
    (history, [check, page], i) => recordListCheck(history, check, page, `2026-12-0${(i % 9) + 1}T10:00:00.000Z`),
    from,
  );

describe('listStoppedWorking', () => {
  it.each<[string, [ListCheck, string][], boolean]>([
    ['nothing seen yet', [], false],
    ['a list that reads', [['read', 'a']], false],
    [
      'one failed page after reading',
      [
        ['read', 'a'],
        ['missed', 'b'],
      ],
      false,
    ],
    [
      'two failed pages after reading',
      [
        ['read', 'a'],
        ['missed', 'b'],
        ['incomplete', 'c'],
      ],
      true,
    ],
    [
      'the same failed page twice',
      [
        ['read', 'a'],
        ['missed', 'b'],
        ['missed', 'b'],
      ],
      false,
    ],
    [
      'failures without any read before: the config never worked here',
      [
        ['missed', 'a'],
        ['missed', 'b'],
      ],
      false,
    ],
    [
      'failures before the first read do not count',
      [
        ['missed', 'a'],
        ['missed', 'b'],
        ['read', 'c'],
      ],
      false,
    ],
    [
      'a read clears the failures',
      [
        ['read', 'a'],
        ['missed', 'b'],
        ['missed', 'c'],
        ['read', 'd'],
      ],
      false,
    ],
    [
      'a read between failures',
      [
        ['read', 'a'],
        ['missed', 'b'],
        ['read', 'a'],
        ['missed', 'c'],
      ],
      false,
    ],
    [
      'pages without lists change nothing',
      [
        ['read', 'a'],
        ['none', 'offer-1'],
        ['missed', 'b'],
        ['none', 'offer-2'],
        ['missed', 'c'],
      ],
      true,
    ],
    [
      'pages without lists do not clear the failures',
      [
        ['read', 'a'],
        ['missed', 'b'],
        ['missed', 'c'],
        ['none', 'd'],
      ],
      true,
    ],
  ])('%s', (_, visits, broken) => {
    expect(listStoppedWorking(replay(visits))).toBe(broken);
  });
});

describe('recordListCheck', () => {
  it('keeps the failures of the most recent pages only', () => {
    const pages = Array.from({ length: 30 }, (_, i): [ListCheck, string] => ['missed', `page-${i}`]);
    const history = replay([['read', 'a'], ...pages]);
    expect(history.failedPages.length).toBeLessThanOrEqual(10);
    expect(history.failedPages.at(-1)).toBe('page-29');
    expect(listStoppedWorking(history)).toBe(true);
  });
});
