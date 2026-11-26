// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS, listSelectors, type ListSelectors } from '@/lib/config/portals';
import { validatePortalEntry } from '@/lib/config/validate';
import { detectList } from '@/lib/detect/detect';
import { entryFromDetection } from '@/lib/detect/entry';
import { findCards, readCard } from '@/lib/extract/cards';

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
