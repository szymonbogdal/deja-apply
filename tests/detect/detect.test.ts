// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectList } from '@/lib/detect/detect';
import type { ListDetection } from '@/lib/detect/types';
import { cleanText, UI_ATTR } from '@/lib/extract/dom';

interface Offer {
  title: string;
  company: string;
  url?: string;
}

interface Expected {
  page: string;
  offers: Offer[];
}

function load(html: string) {
  document.open();
  document.write(html);
  document.close();
}

const fixture = (name: string) => readFileSync(join(__dirname, '..', 'fixtures', name), 'utf8');

function detectFixture(name: string) {
  const expected = JSON.parse(fixture(`${name}-list.expected.json`)) as Expected;
  load(fixture(`${name}-list.html`));
  return { expected, detection: detectList(document, expected.page) };
}

const read = (detection: ListDetection | null): Offer[] =>
  (detection?.offers ?? []).map((offer) => ({
    title: cleanText(offer.title.textContent),
    company: cleanText(offer.company?.textContent),
    url: offer.url,
  }));

/** A list with a menu and a footer around it, as on job boards. */
function page(cards: string[], list = (items: string) => `<ul>${items}</ul>`): string {
  const nav = '<nav><a href="/">Home</a><a href="/companies">Companies</a><a href="/salaries">Salaries</a></nav>';
  const footer = '<footer><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/help">Help</a></footer>';
  return `<body><header>${nav}</header><main>${list(cards.join(''))}</main>${footer}</body>`;
}

const JOBS = [
  ['PHP Developer', 'Acme', 'Warszawa'],
  ['Senior Java Engineer', 'Globex', 'Kraków'],
  ['Tester oprogramowania', 'Initech', 'Gdańsk'],
  ['Data Analyst', 'Umbrella', 'Poznań'],
  ['Frontend Developer (k/m)', 'Hooli', 'Wrocław'],
  ['Kierownik projektu', 'Vandelay', 'Łódź'],
] as const;

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-');

describe('job boards (fixtures): offers found, with the right title and company', () => {
  it.each([
    ['nofluffjobs', 20],
    ['bulldogjob', 16],
    ['theprotocol', 30],
    ['olx', 30],
    ['indeed', 15],
    ['solidjobs', 16],
    ['linkedin', 30],
    ['aplikuj', 30],
    ['jooble', 20],
    ['justjoin', 20],
    ['pracuj', 14],
  ])('%s: all %i offers', (name, count) => {
    const { expected, detection } = detectFixture(name);
    expect(expected.offers).toHaveLength(count);
    expect(read(detection)).toEqual(expected.offers);
    expect(detection!.confidence.title).toBe('high');
    expect(detection!.confidence.company).not.toBe('low');
  });

  it('praca.pl: misses the 7 offers listed in several regions, which link each region rather than the offer', () => {
    const { expected, detection } = detectFixture('praca-pl');
    const found = read(detection);
    expect(found).toHaveLength(23);
    expect(found).toEqual(expected.offers.filter((offer) => found.some((f) => f.url === offer.url)));
    expect(detection!.confidence.title).toBe('medium');
  });

  it('olx.pl phones: finds the list, but titles without job words make it unsure of everything but the cards', () => {
    const { expected, detection } = detectFixture('olx-phones');
    expect(read(detection).map(({ title, url }) => ({ title, url }))).toEqual(
      expected.offers.map(({ title, url }) => ({ title, url })),
    );
    expect(detection!.confidence).toMatchObject({ title: 'low', company: 'low' });
  });

  it('ignores the extension’s own elements and links in the cards', () => {
    const { expected, detection } = detectFixture('justjoin');
    for (const { card } of detection!.offers) {
      card.insertAdjacentHTML(
        'beforeend',
        `<div ${UI_ATTR}><a href="/job-offer/saved-offer">Saved: Senior PHP Developer</a><p>Acme Sp. z o.o.</p></div>`,
      );
    }
    expect(read(detectList(document, expected.page))).toEqual(expected.offers);
  });
});

describe('what it must not take for a list of offers', () => {
  it.each([
    ['justjoin-offer.html', 'https://justjoin.it/job-offer/p-p-solutions-senior-fullstack-php-developer-warszawa-php'],
    ['pracuj-offer.html', 'https://www.pracuj.pl/praca/backend-developer-f-m-szczecin,oferta,1004361994'],
  ])('a single offer page: %s', (file, url) => {
    load(fixture(file));
    expect(detectList(document, url)).toBeNull();
  });

  it('a page with menus and a footer only', () => {
    load(page([], () => '<h1>Find a job</h1><p>Search among thousands of offers.</p>'));
    expect(detectList(document, 'https://jobs.example.com/')).toBeNull();
  });

  it('a list of two offers', () => {
    load(
      page(JOBS.slice(0, 2).map(([t, c, p]) => `<li><a href="/job/${slug(t)}">${t}</a><p>${c}</p><p>${p}</p></li>`)),
    );
    expect(detectList(document, 'https://jobs.example.com/')).toBeNull();
  });

  it('a menu with more links than the list has offers', () => {
    const menu = Array.from(
      { length: 80 },
      (_, i) => `<li><a href="/jobs/category-${i}">Praca Developer ${i}</a></li>`,
    );
    const offers = JOBS.map(
      ([t, c, p]) => `<li><a href="/job/${slug(t)}"><h3>${t}</h3></a><p>${c}</p><p>${p}</p><p>B2B</p></li>`,
    );
    load(`<body><aside><ul>${menu.join('')}</ul></aside><main><ul>${offers.join('')}</ul></main></body>`);
    expect(read(detectList(document, 'https://jobs.example.com/')).map((offer) => offer.title)).toEqual(
      JOBS.map(([title]) => title),
    );
  });
});

describe('lists that broke the detection on job boards outside the fixtures', () => {
  const base = 'https://jobs.example.com/search';

  it('offer links that spell the offer win over apply links and searches (remoteok.com)', () => {
    const rows = JOBS.map(([t, c], i) => {
      const id = 1000 + i;
      return (
        `<tr class="job job-${id}"><td><a href="/remote-jobs/remote-${slug(t)}-${slug(c)}-${id}"><h2>${t}</h2></a>` +
        `<h3>${c}</h3><a href="/remote-php-jobs">PHP</a><a href="/l/${id}">Apply as ${t}</a></td></tr>` +
        `<tr class="expand expand-${id}"><td><p>${c} is hiring a ${t}.</p><p>We offer remote work.</p>` +
        `<p>Equipment, budget and a team.</p><p>Send your CV.</p><p>${c} answers in a week.</p>` +
        `<a href="/l/${id}">Apply for ${t}</a></td></tr>`
      );
    });
    const searches = ['php', 'java', 'react', 'python', 'golang', 'ruby', 'rust', 'devops', 'qa', 'data']
      .map((tech, i) => `<li><a href="/remote-${tech}-jobs">Remote ${tech} jobs</a><span>${120 + i}</span></li>`)
      .join('');
    load(page(rows, (items) => `<table><tbody>${items}</tbody></table><ul>${searches}</ul>`));
    expect(read(detectList(document, base))).toEqual(
      JOBS.map(([title, company], i) => ({
        title,
        company,
        url: `https://jobs.example.com/remote-jobs/remote-${slug(title)}-${slug(company)}-${1000 + i}`,
      })),
    );
  });

  it('reads the company after a label (oferty.praca.gov.pl)', () => {
    const cards = JOBS.map(
      ([t, c, p]) =>
        `<li><h3><a href="/oferta/${slug(t)}">${t}</a></h3><div><span>Miejsce pracy:</span><span>${p}, centrum</span></div>` +
        `<div><span>Pracodawca:</span><span>Zakład ${c}</span></div><div><span>Dostępne od:</span><span>3 dni</span></div></li>`,
    );
    load(page(cards));
    expect(read(detectList(document, base)).map((offer) => offer.company)).toEqual(JOBS.map(([, c]) => `Zakład ${c}`));
  });

  it('reads the company next to a logo without a description (jobs.ch)', () => {
    const cards = JOBS.map(
      ([t, c, p]) =>
        `<li><a href="/vacancies/detail/${slug(t)}"><span>Last week</span><b>${t}</b><p>${p}</p><p>80 – 100%</p>` +
        `<div><div><img alt="" src="logo.png"></div><p>${c} Verwaltung</p></div></a></li>`,
    );
    load(page(cards));
    expect(read(detectList(document, base)).map((offer) => offer.company)).toEqual(
      JOBS.map(([, c]) => `${c} Verwaltung`),
    );
  });
});

describe('companies the user applied to', () => {
  const cards = JOBS.map(
    ([t, c], i) =>
      `<li><a href="/job/${slug(t)}"><h3>${t}</h3></a><p>${c}</p><p>${i % 2 ? 'Backend' : 'Frontend'}</p></li>`,
  );

  it('tell which text is the company when nothing else does', () => {
    load(page(cards));
    expect(detectList(document, 'https://jobs.example.com/')!.confidence.company).toBeNull();
    const detection = detectList(document, 'https://jobs.example.com/', ['ACME sp. z o.o.', 'Globex']);
    expect(read(detection).map((offer) => offer.company)).toEqual(JOBS.map(([, c]) => c));
  });
});
