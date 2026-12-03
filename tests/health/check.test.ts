// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS, type PortalEntry } from '@/lib/config/portals';
import { checkListPage } from '@/lib/health/check';

function load(html: string) {
  document.open();
  document.write(html);
  document.close();
}

const fixture = (name: string) => readFileSync(join(__dirname, '..', 'fixtures', name), 'utf8');

function loadList(name: string): string {
  load(fixture(`${name}-list.html`));
  return (JSON.parse(fixture(`${name}-list.expected.json`)) as { page: string }).page;
}

const JUSTJOIN = BUILTIN_PORTALS['justjoin.it']!;
const PRACUJ = BUILTIN_PORTALS['pracuj.pl']!;

/** Selectors written for a layout the site no longer has. */
const OUTDATED: PortalEntry = {
  card: "closest:a[href*='/old-offer/']",
  title: '.offer-title',
  company: '.offer-company',
};

describe('a list config that still works', () => {
  it.each([
    ['justjoin', JUSTJOIN],
    ['pracuj', PRACUJ],
    [
      'nofluffjobs',
      {
        card: "closest:a[href*='/job/']",
        title: "[data-cy='title position on the job offer listing']",
        company: '.tw-row-start-4 > span:first-of-type',
        link: "a[href*='/job/']",
      },
    ],
  ])('%s: reads the list', (name, entry) => {
    const base = loadList(name);
    expect(checkListPage(document, entry, base)).toBe('read');
  });

  it('reads a list where a few offers lack the company, as with anonymous employers', () => {
    const cards = ['Acme', 'Globex', '', 'Initech'].map(
      (company, i) =>
        `<li><a href="/offer/${i}"><h2>PHP Developer ${i}</h2></a><span class="company">${company}</span></li>`,
    );
    load(`<body><main><ul>${cards.join('')}</ul></main></body>`);
    const entry = { card: 'closest:a[href^="/offer/"]', title: 'h2', company: '.company' };
    expect(checkListPage(document, entry, 'https://example.com/jobs')).toBe('read');
  });
});

describe('a list config that stopped working', () => {
  it.each(['nofluffjobs', 'bulldogjob', 'theprotocol', 'solidjobs', 'linkedin', 'aplikuj', 'justjoin', 'pracuj'])(
    '%s: misses offers that the detection still sees',
    (name) => {
      const base = loadList(name);
      expect(checkListPage(document, OUTDATED, base)).toBe('missed');
    },
  );

  it.each([
    ['justjoin', { ...JUSTJOIN, company: '.company-name-from-before' }],
    ['pracuj', { ...PRACUJ, company: '[data-test="old-company-name"]' }],
    ['pracuj', { ...PRACUJ, title: '[data-test="old-offer-title"]' }],
  ])('%s: finds the cards, but not their fields', (name, entry) => {
    const base = loadList(name);
    expect(checkListPage(document, entry as PortalEntry, base)).toBe('incomplete');
  });
});

describe('pages where finding no offers is not a failure', () => {
  it.each([
    ['justjoin-offer.html', JUSTJOIN, 'https://justjoin.it/job-offer/acme-php-developer-warszawa-php'],
    ['pracuj-offer.html', PRACUJ, 'https://www.pracuj.pl/praca/php-developer-warszawa,oferta,1005211808'],
  ])('%s: an offer page', (name, entry, base) => {
    load(fixture(name));
    expect(checkListPage(document, entry, base)).toBe('none');
  });

  it.each([
    ['an empty page', '<body></body>'],
    [
      'a search without results',
      `<body><header><nav><a href="/">Home</a><a href="/companies">Companies</a></nav></header>
        <main><h1>No offers for “cobol”</h1><p>Try another search.</p></main>
        <footer><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/help">Help</a></footer></body>`,
    ],
    [
      'a list of companies, not offers',
      `<body><main><ul>${['Acme', 'Globex', 'Initech', 'Umbrella']
        .map((name) => `<li><a href="/company/${name.toLowerCase()}">${name}</a></li>`)
        .join('')}</ul></main></body>`,
    ],
  ])('%s', (_, html) => {
    load(html);
    expect(checkListPage(document, OUTDATED, 'https://example.com/jobs?q=cobol')).toBe('none');
  });

  it('a site without a list config', () => {
    loadList('nofluffjobs');
    expect(checkListPage(document, { offer: { apply: 'button' } }, 'https://nofluffjobs.com/pl/PHP')).toBe('none');
  });

  it('a few cards that cannot be read, while nothing on the page looks like a list of offers', () => {
    load('<body><main><a class="promo" href="/offer/1">See our featured offer</a></main></body>');
    const entry = { card: 'closest:a.promo', title: 'h2', company: '.company' };
    expect(checkListPage(document, entry, 'https://example.com/')).toBe('none');
  });
});
