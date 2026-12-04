// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS, listSelectors, type ListSelectors } from '@/lib/config/portals';
import { validatePortalEntry } from '@/lib/config/validate';
import { detectList } from '@/lib/detect/detect';
import { entryFromDetection, listAroundTitles } from '@/lib/detect/entry';
import { findCards, readCard } from '@/lib/extract/cards';
import { cleanText } from '@/lib/extract/dom';
import { cleanUrl } from '@/lib/matching/url';
import { fieldSelector } from '@/lib/selectors/fields';

interface Offer {
  title: string;
  company: string;
  url?: string;
}

function load(html: string) {
  document.open();
  document.write(html);
  document.close();
}

const fixture = (name: string) => readFileSync(join(__dirname, '..', 'fixtures', name), 'utf8');

function entryFor(name: string) {
  const expected = JSON.parse(fixture(`${name}-list.expected.json`)) as { page: string; offers: Offer[] };
  load(fixture(`${name}-list.html`));
  return { expected, entry: entryFromDetection(detectList(document, expected.page)!, expected.page) };
}

/** The offers a site config reads from the page, as the content script would. */
const readOffers = (entry: Omit<ListSelectors, 'company'> & { company?: string }, page: string): Offer[] => {
  const complete = { company: '', ...entry };
  return findCards(document, complete, page)
    .map((card) => readCard(card, complete, page))
    .filter((offer) => offer.title)
    .map(({ title, company, url }) => ({ title, company, url }));
};

const closest = (link: string, title: string, company: string) => ({ card: `closest:${link}`, link, title, company });

describe('job boards (fixtures): a config from the detection reads every detected offer', () => {
  it.each([
    [
      'nofluffjobs',
      closest(
        "a[href*='/job/']",
        "[data-cy='title position on the job offer listing']",
        '.tw-pr-7 > span:first-of-type',
      ),
    ],
    ['bulldogjob', closest("a[href*='/jobs/']", '.break-words', '.mt-2')],
    [
      'theprotocol',
      closest("[data-test='list-item-offer']", "[data-test='text-jobTitle']", "[data-test='text-employerName']"),
    ],
    [
      'olx',
      closest(
        "[data-testid='card-title-link']",
        "[data-testid='card-title-link']",
        "[data-testid='card-title-link'] + p",
      ),
    ],
    ['indeed', closest("a[href*='/rc/']", "a[href*='/rc/']", "[data-testid='company-name']")],
    ['solidjobs', closest("a[href*='/offer/']", '.h5', '.fa-buildings + span')],
    ['linkedin', closest("a[href*='/view/']", '.base-search-card__title', "a[href*='/company/']")],
    ['aplikuj', closest("a[href*='/oferta/']", 'h3', ".offer-company-name, a[href*='/pracodawca/']")],
    ['jooble', closest('.job_card_link', '.job_card_link', "[data-test-name='_companyName']")],
    ['justjoin', closest("a[href*='/job-offer/']", '.offer_list_offer_title_link', 'div:first-of-type > p')],
    ['pracuj', closest("[data-test='link-offer']", "[data-test='offer-title']", "[data-test='text-company-name']")],
  ])('%s', (name, expectedEntry) => {
    const { expected, entry } = entryFor(name);
    expect(entry).toEqual(expectedEntry);
    expect(validatePortalEntry(entry)).toEqual([]);
    expect(readOffers(entry!, expected.page)).toEqual(expected.offers);
  });

  it('praca.pl: the offers the detection found, without the 7 that link each region', () => {
    const { expected, entry } = entryFor('praca-pl');
    expect(entry).toEqual(closest('.listing-v2__heading > a', '.listing-v2__title', '.listing-v2__employer'));
    const offers = readOffers(entry!, expected.page);
    expect(offers).toHaveLength(23);
    expect(offers).toEqual(expected.offers.filter((offer) => offers.some((o) => o.url === offer.url)));
  });

  it('olx.pl phones: no company in a list that is not of job offers', () => {
    const { expected, entry } = entryFor('olx-phones');
    expect(entry).toEqual({
      card: "closest:a[href*='/oferta/']",
      link: "a[href*='/oferta/']",
      title: "[data-testid='card-title-link']",
    });
    expect(readOffers(entry!, expected.page).map(({ title, url }) => ({ title, url }))).toEqual(
      expected.offers.map(({ title, url }) => ({ title, url })),
    );
  });

  it.each(['pracuj', 'justjoin'])('%s: reads what the built-in config reads', (name) => {
    const { expected, entry } = entryFor(name);
    const builtIn = readOffers(
      listSelectors(BUILTIN_PORTALS[name === 'pracuj' ? 'pracuj.pl' : 'justjoin.it']!)!,
      expected.page,
    );
    expect(readOffers(entry!, expected.page)).toEqual(builtIn);
  });
});

/** The element a user clicks to pick a text of an offer: the innermost one that shows it, next to the offer's link. */
function clickOn(offer: Offer, text: string, page: string): Element {
  const shows = (el: Element) => cleanText(el.textContent) === text;
  const links = [...document.querySelectorAll('[href]')].filter(
    (link) => cleanUrl(link.getAttribute('href')!, page) === offer.url,
  );
  for (const link of links) {
    for (let node: Element | null = link; node; node = node.parentElement) {
      const hit = [node, ...node.querySelectorAll('*')].find((el) => shows(el) && ![...el.children].some(shows));
      if (hit) return hit;
    }
  }
  throw new Error(`"${text}" not found`);
}

/** The config the user builds by clicking the titles and then the companies of these offers. */
function entryFromClicks(name: string, titleClicks: number[], companyClicks: number[]) {
  const expected = JSON.parse(fixture(`${name}-list.expected.json`)) as { page: string; offers: Offer[] };
  load(fixture(`${name}-list.html`));
  const { page, offers } = expected;
  const titles = titleClicks.map((i) => clickOn(offers[i]!, offers[i]!.title, page));
  const companies = companyClicks.map((i) => clickOn(offers[i]!, offers[i]!.company, page));
  const list = listAroundTitles(titles, page);
  if (!list) return { expected, entry: null };
  const title = fieldSelector(list.cards, titles);
  const company = fieldSelector(list.cards, companies);
  return { expected, entry: { card: `closest:${list.link}`, link: list.link, title: title!, company: company! } };
}

describe('job boards (fixtures): a config from clicks on titles and companies reads every offer', () => {
  it.each([
    [
      'nofluffjobs',
      [1],
      [1],
      closest("a[href*='/job/']", "[data-cy='title position on the job offer listing']", '.tw-text-ink > span'),
    ],
    ['bulldogjob', [1], [1], closest("a[href*='/jobs/']", '.break-words', '.mt-2')],
    [
      'theprotocol',
      [1],
      [1],
      closest("[data-test='list-item-offer']", "[data-test='text-jobTitle']", "[data-test='text-employerName']"),
    ],
    [
      'olx',
      [1],
      [1],
      closest(
        "[data-testid='card-title-link']",
        "[data-testid='card-title-link']",
        "[data-testid='card-title-link'] + p",
      ),
    ],
    ['indeed', [1], [1], closest("a[href*='/rc/']", "a[href*='/rc/']", "[data-testid='company-name']")],
    ['solidjobs', [1], [1], closest("a[href*='/offer/']", '.h5', '.fa-buildings + span')],
    ['linkedin', [1], [1], closest("a[href*='/view/']", "a[href*='/jobs/']", "a[href*='/company/']")],
    ['justjoin', [1], [1], closest("a[href*='/job-offer/']", '.offer_list_offer_title_link', 'div:first-of-type > p')],
    [
      'jooble: offers that open on the board and offers that open the employer’s site',
      [0, 2],
      [0],
      closest('.job_card_link', '.job_card_link', "[data-test-name='_companyName']"),
    ],
    [
      'pracuj: the list and the recommended offers',
      [1, 13],
      [1],
      closest("[data-test='link-offer']", "[data-test='offer-title']", "[data-test='text-company-name']"),
    ],
    [
      'aplikuj: the featured carousel and the list',
      [1],
      [1, 10],
      closest("a[href*='/oferta/']", '.offer-title', ".offer-company-name, a[href*='/pracodawca/']"),
    ],
  ])('%s', (title, titleClicks, companyClicks, expectedEntry) => {
    const { expected, entry } = entryFromClicks(title.split(':')[0]!, titleClicks, companyClicks);
    expect(entry).toEqual(expectedEntry);
    expect(readOffers(entry!, expected.page)).toEqual(expected.offers);
  });

  it('praca.pl: leaves out the pagination, which links pages the way offers are linked', () => {
    const { expected, entry } = entryFromClicks('praca-pl', [1], [1]);
    expect(entry).toEqual(closest('.listing-v2__heading > a', '.listing-v2__title', '.listing-v2__employer'));
    expect(readOffers(entry!, expected.page)).toHaveLength(23);
  });

  it('finds no list for a title without any link near it', () => {
    load('<body><main><h3>PHP Developer</h3><p>Acme</p></main></body>');
    expect(listAroundTitles([document.querySelector('h3')!], 'https://example.com/jobs')).toBeNull();
  });
});

describe('lists without offer links: cards found by repetition', () => {
  const base = 'https://example.com/jobs';
  const card = (attrs: string, title: string, company: string) =>
    `<li ${attrs}><div><h3><span>Selected: ${title}</span><span>${title}</span></h3></div><div><p>${company}</p></div><div><p>Remote</p></div></li>`;
  const titleIn = (i: number) => document.querySelectorAll('h3')[i]!.querySelectorAll('span')[1]!;

  it('linkedin search results: a config from clicks on a title and a company reads every offer', () => {
    const expected = JSON.parse(fixture('linkedin-search-results-list.expected.json')) as {
      page: string;
      offers: Offer[];
    };
    load(fixture('linkedin-search-results-list.html'));
    const cards = document.querySelectorAll('[role=button]');
    const title = cards[1]!.querySelector('p > span[aria-hidden]')!;
    const company = cards[1]!.querySelectorAll('p')[1]!;
    const list = listAroundTitles([title], expected.page)!;
    const entry = {
      card: list.card,
      title: fieldSelector(list.cards, [title])!,
      company: fieldSelector(list.cards, [company])!,
    };
    expect(list.link).toBeUndefined();
    expect(entry).toEqual({
      card: "[componentkey^='job-card-component-ref-']",
      title: 'div:first-of-type > p > span:nth-of-type(2)',
      company: 'div:nth-of-type(2) > p',
    });
    expect(validatePortalEntry(entry)).toEqual([]);
    expect(readOffers(entry, expected.page)).toEqual(expected.offers.map((offer) => ({ ...offer, url: undefined })));
  });

  it('takes the cards, not the fields that repeat inside a card', () => {
    load(`<body><ul>${['A', 'B', 'C', 'D'].map((t) => card('', t, `${t} Inc`)).join('')}</ul></body>`);
    const list = listAroundTitles([titleIn(1)], base)!;
    expect(list.cards.map((c) => c.localName)).toEqual(['li', 'li', 'li', 'li']);
  });

  it('leaves out lists of the same tag elsewhere on the page', () => {
    load(
      `<body><nav><ul><li><a href="/a">Jobs</a></li><li><a href="/b">Companies</a></li><li><a href="/c">Salaries</a></li></ul></nav><main><ul class="results">${['A', 'B', 'C'].map((t) => card('', t, 'X')).join('')}</ul></main></body>`,
    );
    const list = listAroundTitles([titleIn(0)], base)!;
    expect(list.card).toBe('.results > li');
    expect(list.cards).toHaveLength(3);
  });

  it('takes the stable part of an attribute that holds the offer id', () => {
    load(
      `<body><ul>${[1, 2, 3].map((i) => card(`id="job-card-${4459693340 + i}"`, `T${i}`, 'X')).join('')}<li><p>Promoted</p></li></ul></body>`,
    );
    const list = listAroundTitles([titleIn(0)], base)!;
    expect(list.card).toBe("[id^='job-card-']");
    expect(list.cards).toHaveLength(3);
  });

  it('keeps the clicked title in the list when an earlier pick is in a list with links', () => {
    const linked = ['Jobs', 'Companies', 'Salaries']
      .map((t, i) => `<li><a href="/offer/${i + 1}">${t}</a><p>Section</p></li>`)
      .join('');
    load(
      `<body><ul class="menu">${linked}</ul><ul>${['A', 'B', 'C'].map((t) => card('', t, 'X')).join('')}</ul></body>`,
    );
    const list = listAroundTitles([document.querySelector('.menu a')!, titleIn(0)], base)!;
    expect(list.cards.some((c) => c.contains(titleIn(0)))).toBe(true);
  });

  it.each([
    ['two cards are no list', `<ul>${card('', 'A', 'X')}${card('', 'B', 'Y')}</ul>`],
    ['a title with fields beside it', '<main><h3>PHP Developer</h3><p>Acme</p><p>Remote</p><p>Full-time</p></main>'],
  ])('finds no list: %s', (_, html) => {
    load(`<body>${html}</body>`);
    const title = document.querySelector('h3 > span:last-child') ?? document.querySelector('h3')!;
    expect(listAroundTitles([title], base)).toBeNull();
  });
});
