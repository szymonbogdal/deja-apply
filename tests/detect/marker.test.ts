// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS, listSelectors, type ListSelectors } from '@/lib/config/portals';
import { detectList } from '@/lib/detect/detect';
import { entryFromDetection } from '@/lib/detect/entry';
import { proposeAppliedMarker } from '@/lib/detect/marker';
import { findCards, readCard } from '@/lib/extract/cards';
import { UI_ATTR } from '@/lib/extract/dom';

function load(html: string) {
  document.open();
  document.write(html);
  document.close();
}

const fixture = (name: string) => readFileSync(join(__dirname, '..', 'fixtures', name), 'utf8');

const builtIn = (domain: string): ListSelectors => ({
  ...listSelectors(BUILTIN_PORTALS[domain]!)!,
  applied: undefined,
});

const NOFLUFFJOBS: ListSelectors = {
  card: "closest:a[href*='/job/']",
  title: "[data-cy='title position on the job offer listing']",
  company: '.tw-row-start-4 > span:first-of-type',
  link: "a[href*='/job/']",
};

const LIST: ListSelectors = { card: 'li', title: 'h3', company: 'p' };

function list(cards: string[]): Element[] {
  const items = cards.map((html, i) => `<li><h3>Developer ${i}</h3><p>Acme ${i}</p>${html}</li>`);
  document.body.innerHTML = `<nav><a href="/">Home</a><span>Applied</span></nav><ul>${items.join('')}</ul>`;
  return [...document.querySelectorAll('li')];
}

const someMarked = (marker: string, unmarked = '') => list([unmarked, marker, unmarked, marker, unmarked, unmarked]);

describe('job boards (fixtures)', () => {
  it('pracuj.pl: the marker shown to a logged-in user (2026-11-25)', () => {
    load(fixture('pracuj-list.html'));
    const base = 'https://it.pracuj.pl/praca?et=17%2C4&sc=0&itth=40';
    const entry = builtIn('pracuj.pl');
    const cards = findCards(document, entry, base);
    const marker = '<div class="offer-tile_s5CP-" data-test="applied-text"><span>Zaaplikowano</span><svg></svg></div>';
    for (const i of [2, 5]) cards[i]!.querySelector(entry.title)!.insertAdjacentHTML('afterend', marker);
    const applied = proposeAppliedMarker(cards, entry);
    expect(applied).toBe("[data-test='applied-text']");
    expect(cards.map((card) => readCard(card, { ...entry, applied: applied! }, base).appliedText)).toEqual(
      cards.map((_, i) => ([2, 5].includes(i) ? 'Zaaplikowano' : undefined)),
    );
  });

  it('justjoin.it: the marker is an icon with a label only (2026-11-25)', () => {
    load(fixture('justjoin-list.html'));
    const base = 'https://justjoin.it/job-offers/all-locations/php';
    const entry = builtIn('justjoin.it');
    const cards = findCards(document, entry, base);
    cards[1]!.insertAdjacentHTML(
      'beforeend',
      '<div class="MuiBox-root mui-1dvu7gh" role="img" aria-label="Applied"><div class="MuiBox-root mui-16adpat"></div></div>',
    );
    const applied = proposeAppliedMarker(cards, entry)!;
    expect(cards.map((card) => readCard(card, { ...entry, applied }, base).appliedText !== undefined)).toEqual(
      cards.map((_, i) => i === 1),
    );
  });

  it('nofluffjobs.com: the marker with the time since applying, found on a live list (2026-11-27)', () => {
    const page = 'https://nofluffjobs.com/pl/PHP';
    load(fixture('nofluffjobs-list.html'));
    const entry = NOFLUFFJOBS;
    const cards = findCards(document, entry, page);
    const marker =
      '<div class="cq-md:tw-pr-0 tw-col-start-2 tw-flex tw-items-center tw-row-start-5 tw-text-teal tw-text-xs ng-star-inserted"><inline-icon commonicon="check" class="common-icon"><svg class="inline-svg"><use href="#common-check"></use></svg></inline-icon> Zaaplikowano:&nbsp; <span class="tw-text-gray">8 dni temu</span></div>';
    for (const i of [7, 11])
      cards[i]!.querySelector(entry.company)!.parentElement!.insertAdjacentHTML('afterend', marker);
    const applied = proposeAppliedMarker(cards, entry)!;
    expect(cards.map((card) => readCard(card, { ...entry, applied }, page).appliedText)).toEqual(
      cards.map((_, i) => ([7, 11].includes(i) ? 'Zaaplikowano: 8 dni temu' : undefined)),
    );
  });

  it.each(['pracuj', 'justjoin', 'nofluffjobs', 'theprotocol', 'bulldogjob', 'indeed', 'linkedin', 'aplikuj', 'olx'])(
    '%s: nothing on a list without the marker, "Aplikuj" buttons and all',
    (name) => {
      const { page } = JSON.parse(fixture(`${name}-list.expected.json`)) as { page: string };
      load(fixture(`${name}-list.html`));
      const entry = entryFromDetection(detectList(document, page)!, page)!;
      const selectors = { company: '', ...entry };
      expect(proposeAppliedMarker(findCards(document, selectors, page), selectors)).toBeNull();
    },
  );
});

describe('which labels it takes for the marker', () => {
  it.each([
    'Applied',
    'APPLIED',
    'Applied 3 days ago',
    'Applied on 12.10.2026',
    'You applied',
    'Already applied',
    'Application sent',
    'Application submitted',
    'Zaaplikowano',
    'Zaaplikowano 12.10',
    'Zaaplikowałeś',
    'Zaaplikowałaś 2 dni temu',
    'Aplikowano',
    'Już aplikowałeś',
    'Aplikacja wysłana',
    'Złożono aplikację',
    'Wysłano CV',
    'CV wysłane',
  ])('%s', (text) => {
    expect(proposeAppliedMarker(someMarked(`<span>${text}</span>`), LIST)).toBe('span');
  });

  it.each([
    'Aplikuj',
    'Aplikuj szybko',
    'Apply',
    'Easy Apply',
    'Apply now',
    'Aplikacja online',
    'Applied before? Read our tips on what to do next',
    'Szybka aplikacja',
    'Nie aplikowano',
    'Promoted',
  ])('not %s', (text) => {
    expect(proposeAppliedMarker(someMarked(`<span>${text}</span>`), LIST)).toBeNull();
  });

  it('from the label of an icon', () => {
    const cards = someMarked('<svg aria-label="Zaaplikowano"></svg>', '<svg aria-label="Save"></svg>');
    expect(proposeAppliedMarker(cards, LIST)).toBe("[aria-label='Zaaplikowano']");
  });
});

describe('where it looks for the marker', () => {
  it('the innermost element that says it, not the wrapper around it', () => {
    const cards = someMarked('<div class="status"><b>Zaaplikowano</b></div>', '<div class="status"></div>');
    expect(proposeAppliedMarker(cards, LIST)).toBe('b');
  });

  it.each([
    ['title', (i: number) => `<li><h3>Applied AI Engineer ${i}</h3><p>Acme</p></li>`],
    ['company', (i: number) => `<li><h3>Developer</h3><p>Applied Materials ${i}</p></li>`],
    ['title link', (i: number) => `<li><h3><a href="/o/${i}">Applied Scientist</a></h3><p>Acme</p></li>`],
  ])('never in the %s', (_, card) => {
    document.body.innerHTML = `<ul>${[0, 1, 2, 3].map((i) => (i % 2 ? card(i) : `<li><h3>Dev</h3><p>X</p></li>`)).join('')}</ul>`;
    expect(proposeAppliedMarker([...document.querySelectorAll('li')], LIST)).toBeNull();
  });

  it('never in the extension’s own elements', () => {
    const cards = list(['', '', '']);
    cards[1]!.insertAdjacentHTML('beforeend', `<div ${UI_ATTR}><span>Applied</span></div>`);
    expect(proposeAppliedMarker(cards, LIST)).toBeNull();
  });

  it('nothing when every card says it: that is the board’s wording, not a marker', () => {
    expect(proposeAppliedMarker(list(['<span>Applied</span>', '<span>Applied</span>']), LIST)).toBeNull();
  });

  it('a single card on the page may carry it', () => {
    expect(proposeAppliedMarker(list(['<span>Zaaplikowano</span>']), LIST)).toBe('span');
  });

  it('nothing on a list without cards', () => {
    expect(proposeAppliedMarker([], LIST)).toBeNull();
  });
});
