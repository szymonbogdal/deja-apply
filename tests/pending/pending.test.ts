import { describe, expect, it } from 'vitest';
import type { OfferData } from '@/lib/matching/types';
import {
  addPending,
  linkOpenedTab,
  pendingsForTab,
  unlinkTab,
  withoutExpired,
  withoutOffer,
  type PendingApplication,
} from '@/lib/pending/pending';

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

const offer = (company: string, title: string, url?: string): OfferData => ({ company, title, url });

const pending = (tabIds: number[], createdAt = NOW): PendingApplication => ({
  id: crypto.randomUUID(),
  offer: offer('Acme', 'QA Engineer'),
  tabIds,
  createdAt,
});

describe('addPending', () => {
  const first = offer('Beliani Sp. z o.o.', 'Backend Developer (k/m)', 'https://www.pracuj.pl/praca/backend,oferta,1');

  it.each([
    ['the same offer', first],
    ['another address of the offer', { ...first, url: 'https://www.pracuj.pl/praca/backend,oferta,1?s=list' }],
    ['the offer on another job board', offer('Beliani', 'Backend Developer', 'https://justjoin.it/job-offer/beliani')],
    ['other case and diacritics', offer('BELIANI SP. Z O.O.', 'backend developer k/m')],
  ])('keeps one question for %s, linked to the new tab', (_, again) => {
    const pendings = addPending(addPending([], first, 1, NOW), again, 2, NOW + 1000);
    expect(pendings).toHaveLength(1);
    expect(pendings[0]!.tabIds).toEqual([1, 2]);
    expect(pendings[0]!.createdAt).toBe(NOW);
  });

  it.each([
    ['another title at the same company', offer('Beliani', 'Frontend Developer')],
    ['the same title at another company', offer('Allegro', 'Backend Developer (k/m)')],
    ['another seniority', offer('Beliani', 'Senior Backend Developer')],
  ])('asks separately about %s', (_, other) => {
    expect(addPending(addPending([], first, 1, NOW), other, 1, NOW)).toHaveLength(2);
  });

  it('changes nothing when the tab clicks "Apply" again', () => {
    const pendings = addPending([], first, 1, NOW);
    expect(addPending(pendings, first, 1, NOW)).toBe(pendings);
  });
});

describe('tabs of a pending application', () => {
  it('follows tabs opened from the offer, and the tabs opened from them', () => {
    let pendings = [pending([1])];
    pendings = linkOpenedTab(pendings, 1, 2);
    pendings = linkOpenedTab(pendings, 2, 3);
    pendings = linkOpenedTab(pendings, 7, 8);
    expect(pendings[0]!.tabIds).toEqual([1, 2, 3]);
  });

  it('leaves tabs opened elsewhere unlinked', () => {
    const pendings = [pending([1])];
    expect(linkOpenedTab(pendings, 5, 6)).toBe(pendings);
  });

  it.each([
    ['the offer tab', [1], 1, true],
    ['a tab opened from it', [1, 2], 2, true],
    ['another tab while the offer tab is open', [1], 9, false],
    ['another tab after every tab of the application was closed', [], 9, true],
  ])('shows the question in %s', (_, tabIds, tabId, shown) => {
    expect(pendingsForTab([pending(tabIds)], tabId)).toHaveLength(shown ? 1 : 0);
  });

  it('shows the question everywhere once the last tab of the application closes', () => {
    let pendings = [pending([1, 2])];
    pendings = unlinkTab(pendings, 1);
    expect(pendingsForTab(pendings, 9)).toHaveLength(0);
    pendings = unlinkTab(pendings, 2);
    expect(pendingsForTab(pendings, 9)).toHaveLength(1);
  });
});

describe('withoutExpired', () => {
  it.each([
    ['just created', NOW, 1],
    ['a minute before the end of a day', NOW - DAY + 60_000, 1],
    ['exactly a day old', NOW - DAY, 0],
    ['older than a day', NOW - 2 * DAY, 0],
  ])('keeps a question %s: %i', (_, createdAt, kept) => {
    expect(withoutExpired([pending([1], createdAt)], NOW)).toHaveLength(kept);
  });
});

describe('withoutOffer', () => {
  it('drops the question about an offer saved another way', () => {
    const pendings = [pending([1])];
    expect(withoutOffer(pendings, offer('ACME', 'QA engineer'))).toEqual([]);
    expect(withoutOffer(pendings, offer('Acme', 'QA Lead'))).toBe(pendings);
  });
});
