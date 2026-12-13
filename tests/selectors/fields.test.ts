// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { detectList } from '@/lib/detect/detect';
import { findCards, readCard } from '@/lib/extract/cards';
import { cleanText } from '@/lib/matching/normalize';
import { fieldSelector, markerSelector, type MarkerSelector } from '@/lib/selectors/fields';
import { fixture, load } from '../fixtures/load';

/** What a site config with this selector reads from each card. */
const readAll = (cards: Element[], selector: string | null) =>
  cards.map((card) =>
    selector ? cleanText((card.matches(selector) ? card : card.querySelector(selector))?.textContent) : '',
  );

function detectedFixture(name: string) {
  const { page } = JSON.parse(fixture(`${name}-list.expected.json`)) as { page: string };
  load(fixture(`${name}-list.html`));
  const { offers } = detectList(document, page)!;
  return { cards: offers.map((offer) => offer.card), companies: offers.map((offer) => offer.company) };
}

const texts = (elements: (Element | undefined)[]) => elements.map((el) => cleanText(el?.textContent));

describe('job boards (fixtures)', () => {
  it('aplikuj.pl: a click in the featured carousel reads its cards only, a click in the list adds the rest', () => {
    const { cards, companies } = detectedFixture('aplikuj');
    const featured = fieldSelector(cards, [companies[0]!]);
    expect(featured).toBe('.offer-company-name');
    expect(readAll(cards, featured).filter(Boolean)).toEqual(texts(companies.slice(0, 4)));
    const both = fieldSelector(cards, [companies[0]!, companies[10]!]);
    expect(both).toBe(".offer-company-name, a[href*='/pracodawca/']");
    expect(readAll(cards, both)).toEqual(texts(companies));
  });
});

/** A list of cards, the first ones built by `card` and the last ones by `other`. */
function list(card: (i: number) => string, count = 6, other?: (i: number) => string, others = 0): Element[] {
  const items = Array.from({ length: count + others }, (_, i) => `<li>${i < count ? card(i) : other!(i)}</li>`);
  document.body.innerHTML = `<nav><a href="/">Home</a></nav><ul>${items.join('')}</ul>`;
  return [...document.querySelectorAll('li')];
}

const pick = (cards: Element[], i: number, selector: string) => cards[i]!.querySelector(selector)!;

describe('which selector it prefers', () => {
  const title = (attributes: string) => (i: number) => `<h3 ${attributes}>Developer ${i}</h3><p>Acme ${i}</p>`;

  it.each([
    [
      'a test attribute',
      'data-test="title" itemprop="title" aria-label="Job title" class="title"',
      "[data-test='title']",
    ],
    ['itemprop', 'itemprop="title" aria-label="Job title" class="title"', "[itemprop='title']"],
    ['an aria label', 'aria-label="Job title" class="title"', "[aria-label='Job title']"],
    ['an id', 'id="title"', '#title'],
    ['a class', 'class="title"', '.title'],
    ['the tag', '', 'h3'],
    ['other test attributes', 'data-testid="job-title" class="title"', "[data-testid='job-title']"],
    ['data-qa', 'data-qa="job-title" class="title"', "[data-qa='job-title']"],
    ['data-cy', 'data-cy="job-title" class="title"', "[data-cy='job-title']"],
  ])('%s', (_, attributes, expected) => {
    const cards = list(title(attributes));
    expect(fieldSelector(cards, [pick(cards, 0, 'h3')])).toBe(expected);
  });

  it.each([
    ['CSS-in-JS', 'class="css-1kx9a2b title_Xy3Ab"'],
    ['CSS modules', 'class="JobCard_title__a1B2c"'],
    ['an id with a number', 'id="offer-title-1004361994"'],
    ['a test attribute with an offer id', 'data-test="offer-1004361994"'],
    ['an aria label that repeats the text', 'aria-label="Developer"'],
  ])('skips %s', (_, attributes) => {
    const cards = list((i) => `<h3 ${attributes}>Developer</h3><p>Acme ${i}</p>`);
    expect(fieldSelector(cards, [pick(cards, 0, 'h3')])).toBe('h3');
  });

  it('a link part shared by offers, like an employer profile path', () => {
    const cards = list(
      (i) => `<h3>Developer ${i}</h3><a href="/employer/acme-${i}">Acme ${i}</a><a href="/apply">Apply</a>`,
    );
    expect(fieldSelector(cards, [pick(cards, 0, 'h3 + a')])).toBe("a[href*='/employer/']");
  });

  it('drops an anchor that reads nothing more than the selector without it', () => {
    const cards = list((i) => `<div class="body"><h3>Developer ${i}</h3><p>Acme ${i}</p></div>`);
    expect(fieldSelector(cards, [pick(cards, 0, 'h3')])).toBe('h3');
  });

  it('an anchor when the element alone is not enough', () => {
    const cards = list(
      (i) =>
        `<div class="company"><span>Acme ${i}</span><small>verified</small></div><div class="place"><span>Warszawa</span></div>`,
    );
    expect(fieldSelector(cards, [pick(cards, 0, '.company span')])).toBe('.company > span');
  });

  it('the place among siblings when nothing else tells the elements apart', () => {
    const cards = list(
      (i) => `<div><span>Developer ${i}</span></div><div><span>Acme ${i}</span></div><div><span>Remote</span></div>`,
    );
    const selector = fieldSelector(cards, [pick(cards, 0, 'div:nth-of-type(2) span')]);
    expect(readAll(cards, selector)).toEqual(cards.map((_, i) => `Acme ${i}`));
  });

  it('the picked text, whichever of its wrappers was clicked', () => {
    const cards = list((i) => `<h3 class="title"><b><span>Developer ${i}</span></b></h3><p>Acme</p>`);
    expect(fieldSelector(cards, [pick(cards, 0, 'span')])).toBe('.title');
  });
});

describe('what it must not read', () => {
  it('another text in cards without the field, rather than nothing (olx.pl)', () => {
    const cards = list(
      (i) => `<a href="/job/${i}">Developer ${i}</a><p>Acme ${i}</p><div><p>5 000 zł</p><p>Kraków</p></div>`,
      4,
      (i) => `<a href="/job/${i}">Developer ${i}</a><div><p>5 000 zł</p><p>Kraków</p></div>`,
      2,
    );
    const companies = cards.slice(0, 4).map((card) => card.querySelector('a + p')!);
    const selector = fieldSelector(cards, companies);
    expect(readAll(cards, selector)).toEqual(['Acme 0', 'Acme 1', 'Acme 2', 'Acme 3', '', '']);
  });

  it('one of several values in a card without a pick', () => {
    const cards = list((i) => `<h3>Developer ${i}</h3><p>Acme ${i}</p><p>Kraków</p>`);
    expect(fieldSelector(cards, [pick(cards, 0, 'p')])).not.toBe('p');
  });

  it('an element the user excluded, then it takes a less stable selector that skips it', () => {
    const cards = list(
      (i) => `<h3 data-test="title">Developer ${i}</h3><span class="company">Acme ${i}</span>`,
      5,
      (i) => `<h3 data-test="title">Developer ${i}</h3><span>Promoted</span><span class="company">Initech ${i}</span>`,
      1,
    );
    const picked = [pick(cards, 0, 'span')];
    const before = fieldSelector(cards, picked);
    expect(before).toBe("[data-test='title'] + span");
    expect(readAll(cards, before)[5]).toBe('Promoted');
    const promoted = pick(cards, 5, 'span');
    const after = fieldSelector(cards, picked, [promoted]);
    expect(after).toBe('.company');
    expect(readAll(cards, after)[5]).toBe('Initech 5');
  });

  it('an excluded element through its wrapper with the same text', () => {
    const cards = list((i) => `<h3><a href="/job/${i}">Developer ${i}</a></h3><p><b>Acme ${i}</b></p>`);
    expect(fieldSelector(cards, [pick(cards, 0, 'b')], [pick(cards, 2, 'p')])).toBeNull();
  });

  it('nothing when no pick is inside the cards', () => {
    const cards = list((i) => `<h3>Developer ${i}</h3>`);
    expect(fieldSelector(cards, [document.querySelector('nav a')!])).toBeNull();
    expect(fieldSelector(cards, [])).toBeNull();
  });
});

describe('cards built in two ways', () => {
  const cards = () =>
    list(
      (i) => `<h3>Developer ${i}</h3><span class="company">Acme ${i}</span>`,
      4,
      (i) => `<div class="featured"><h3>Developer ${i}</h3><b class="employer">Globex ${i}</b></div>`,
      2,
    );

  it('one pick reads the cards built like the picked one', () => {
    const all = cards();
    const selector = fieldSelector(all, [pick(all, 0, '.company')]);
    expect(readAll(all, selector)).toEqual(['Acme 0', 'Acme 1', 'Acme 2', 'Acme 3', '', '']);
  });

  it('a pick in each joins two selectors', () => {
    const all = cards();
    const selector = fieldSelector(all, [pick(all, 0, '.company'), pick(all, 4, '.employer')]);
    expect(selector).toBe('.company, .employer');
    expect(readAll(all, selector)).toEqual(['Acme 0', 'Acme 1', 'Acme 2', 'Acme 3', 'Globex 4', 'Globex 5']);
  });

  it('the card itself when it is the picked element', () => {
    document.body.innerHTML = `<ul>${[1, 2, 3].map((i) => `<a class="offer" href="/job/${i}">Developer ${i}</a>`).join('')}</ul>`;
    const all = [...document.querySelectorAll('a')];
    expect(fieldSelector(all, [all[0]!])).toBe("a[href*='/job/']");
  });
});

describe('markerSelector', () => {
  const read = (cards: Element[], selector: string | null) =>
    cards.map((card) => (selector ? (card.querySelector(selector)?.textContent ?? null) : null));

  it.each([
    [
      'by its place next to another text, never by a place that other cards fill with something else',
      (i: number) => `<h3>Developer ${i}</h3><p>Acme</p><span>Applied ${i}.11</span><div><span>Remote</span></div>`,
      (i: number) => `<h3>Developer ${i}</h3><p>Acme</p><div><span>Remote</span></div>`,
      'p + span',
    ],
    [
      'by its label when it is an icon',
      (i: number) => `<h3>Developer ${i}</h3><svg aria-label="Applied" class="icon"></svg>`,
      (i: number) => `<h3>Developer ${i}</h3><svg aria-label="Save" class="icon"></svg>`,
      "[aria-label='Applied']",
    ],
    [
      'whatever date follows the word',
      (i: number) => `<h3>Developer ${i}</h3><em>Zaaplikowano ${i + 1}.10.2026</em>`,
      (i: number) => `<h3>Developer ${i}</h3>`,
      'em',
    ],
  ])('finds the marker %s', (_, applied, other, expected) => {
    const cards = list(applied, 3, other, 3);
    const found = markerSelector(cards, [cards[1]!.querySelector('span, svg, em')!]);
    expect(found).toEqual({ selector: expected });
    expect(read(cards, found!.selector).map((text) => text !== null)).toEqual([true, true, true, false, false, false]);
  });

  const entry = { card: 'li', title: 'h3', company: 'p' };
  const appliedTexts = (cards: Element[], found: MarkerSelector | null) =>
    cards.map(
      (card) => readCard(card, { ...entry, applied: found!.selector, appliedWords: found!.words }, '').appliedText,
    );
  it('linkedin: by its words, as the place of the marker shows "Wyświetlone" on other offers (2026-12-06)', () => {
    const { page } = JSON.parse(fixture('linkedin-search-results-list.expected.json')) as { page: string };
    load(fixture('linkedin-search-results-list.html'));
    const linkedin = {
      card: "[componentkey^='job-card-component-ref-']",
      title: 'p',
      company: 'div:nth-of-type(2) > p',
    };
    const cards = findCards(document, linkedin, page);
    const viewed = (card: Element) => [...card.querySelectorAll('p')].find((p) => p.textContent === 'Wyświetlone');
    const applied = cards.filter(viewed).slice(0, 2);
    for (const card of applied) viewed(card)!.textContent = 'Aplikowano';

    const marker = [...applied[0]!.querySelectorAll('p')].find((p) => p.textContent === 'Aplikowano')!;
    const byWords = markerSelector(cards, [marker])!;
    expect(byWords.words).toEqual(['Aplikowano']);
    const read = cards.map((card) =>
      readCard(card, { ...linkedin, applied: byWords.selector, appliedWords: byWords.words }, page),
    );
    expect(read.map((card) => card.appliedText)).toEqual(
      cards.map((card) => (applied.includes(card) ? 'Aplikowano' : undefined)),
    );
  });

  it.each([
    ['a word', 'Applied', 'Applied'],
    ['a phrase, without the date after it', 'Already applied 3 days ago', 'Already applied'],
    ['a word, without the date before it', '12.10 Applied', 'Applied'],
  ])('by %s, keeping off titles that start with it', (_, marker, words) => {
    const cards = list(
      (i) => `<h3>Applied AI Engineer ${i}</h3><p>Acme</p><div><span>Remote</span><span>${marker}</span></div>`,
      2,
      (i) => `<h3>Applied AI Engineer ${i}</h3><p>Acme</p><div><span>Remote</span><span>Viewed</span></div>`,
      2,
    );
    const found = markerSelector(cards, [cards[0]!.querySelectorAll('span')[1]!]);
    expect(found?.words).toEqual([words]);
    expect(appliedTexts(cards, found).map((text) => text !== undefined)).toEqual([true, true, false, false]);
  });

  it.each([
    ['a place', 'Remote', 'Hybrid'],
    ['a label it does not know as a marker', 'Saved', 'Viewed'],
  ])('none when only the words would tell apart %s, which would import offers by mistake', (_, picked, other) => {
    const cards = list(
      (i) => `<h3>Developer ${i}</h3><p>Acme</p><span>${picked}</span>`,
      2,
      (i) => `<h3>Developer ${i}</h3><p>Acme</p><span>${other}</span>`,
      2,
    );
    expect(markerSelector(cards, [cards[0]!.querySelector('span')!])).toBeNull();
  });

  it('skips an element the user excluded, though it says the same word', () => {
    const cards = list(
      (i) => `<h3>Developer ${i}</h3><b>Applied</b>`,
      3,
      (i) => `<h3>Developer ${i}</h3><p>Promoted</p><b>Applied before? See our tips</b>`,
      1,
    );
    const picked = [cards[0]!.querySelector('b')!];
    expect(markerSelector(cards, picked)).toEqual({ selector: 'b' });
    expect(markerSelector(cards, picked, [cards[3]!.querySelector('b')!])).toEqual({ selector: 'h3 + b' });
  });

  it.each([
    ['an icon without any text or label', '<svg class="applied"></svg>', 'svg'],
    ['an element outside the cards', '', 'nav a'],
  ])('none for %s', (_, marker, picked) => {
    const cards = list((i) => `<h3>Developer ${i}</h3>${marker}`);
    expect(markerSelector(cards, [document.querySelector(picked)!])).toBeNull();
  });
});
