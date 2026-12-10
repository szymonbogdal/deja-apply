// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS, listSelectors, type ListSelectors } from '@/lib/config/portals';
import { findCards, readCard } from '@/lib/extract/cards';
import { UI_ATTR } from '@/lib/extract/dom';
import { fixture, load } from '../fixtures/load';

const readAll = (entry: ListSelectors, base: string) =>
  findCards(document, entry, base).map((card) => readCard(card, entry, base));

function addOwnUi(card: Element, html: string) {
  const ui = document.createElement('div');
  ui.setAttribute(UI_ATTR, '');
  ui.innerHTML = html;
  card.append(ui);
}

describe('pracuj.pl list', () => {
  const entry = listSelectors(BUILTIN_PORTALS['pracuj.pl']!)!;
  const base = 'https://it.pracuj.pl/praca?et=17%2C4&sc=0&itth=40';
  beforeEach(() => load(fixture('pracuj-list.html')));

  it('reads every offer of the list and the recommended ones, complete', () => {
    const cards = readAll(entry, base);
    expect(cards).toHaveLength(14);
    expect(cards.every((c) => c.title && c.company && c.url)).toBe(true);
    expect(new Set(cards.map((c) => c.url)).size).toBe(14);
  });

  it.each([
    [
      0,
      'PHP Developer (m/k)',
      'UNITY-T GROUP sp. z o.o. sp.k.',
      'https://www.pracuj.pl/praca/php-developer-m-k-warszawa-aleje-jerozolimskie-212a,oferta,1005211808',
    ],
    [5, 'C++ / C Developer', 'Cyclad', 'https://www.pracuj.pl/praca/c%2b%2b-c-developer-warszawa,oferta,1005218760'],
    [
      7,
      'Frontend Developer (HTML / JavaScript / PHP)',
      'GRUPA ESPRZEDAŻ Ł. SADŁOWSKI, M. WIEKIERA SPÓŁKA KOMANDYTOWA',
      'https://www.pracuj.pl/praca/frontend-developer-html-javascript-php-warszawa-trawiasta-58,oferta,1005209101',
    ],
    [
      12,
      'Fullstack Developer (Java + Angular)',
      'Scalo Sp. z o.o.',
      'https://www.pracuj.pl/praca/fullstack-developer-java-%2b-angular-warszawa,oferta,1005238523',
    ],
  ])('card %i: title, company and the link without tracking parameters', (index, title, company, url) => {
    expect(readAll(entry, base)[index]).toEqual({ title, company, url, appliedText: undefined });
  });

  it('keeps one offer in two cities as two cards', () => {
    const cyberFolks = readAll(entry, base).filter((c) => c.company === 'cyber_Folks S.A.');
    expect(cyberFolks.map((c) => c.title)).toEqual(['Fullstack Developer (m/f)', 'Fullstack Developer (m/f)']);
    expect(cyberFolks[0]!.url).not.toBe(cyberFolks[1]!.url);
  });

  it('reads the native "applied" marker as shown to a logged-in user (2026-11-25)', () => {
    const card = findCards(document, entry, base)[3]!;
    card.insertAdjacentHTML(
      'beforeend',
      '<div class="offer-tile_s5CP-" data-test="applied-text"><span>Zaaplikowano</span><svg aria-hidden="true"></svg></div>',
    );
    expect(readCard(card, entry, base)).toMatchObject({
      company: 'OMINIMO POLAND sp. z o.o.',
      appliedText: 'Zaaplikowano',
    });
    expect(readCard(findCards(document, entry, base)[4]!, entry, base).appliedText).toBeUndefined();
  });

  it('ignores the extension’s own elements', () => {
    const card = findCards(document, entry, base)[0]!;
    addOwnUi(
      card,
      '<div data-test="default-offer"><span data-test="offer-title">Saved</span></div><span data-test="applied-text">Applied</span>',
    );
    expect(findCards(document, entry, base)).toHaveLength(14);
    expect(readCard(card, entry, base)).toMatchObject({ title: 'PHP Developer (m/k)', appliedText: undefined });
  });
});

describe('justjoin.it list', () => {
  const entry = listSelectors(BUILTIN_PORTALS['justjoin.it']!)!;
  const base = 'https://justjoin.it/job-offers/all-locations/php';
  beforeEach(() => load(fixture('justjoin-list.html')));

  it('finds one card per offer, although each has two links to it', () => {
    expect(document.querySelectorAll("a[href*='/job-offer/']")).toHaveLength(40);
    const cards = readAll(entry, base);
    expect(cards).toHaveLength(20);
    expect(cards.every((c) => c.title && c.company && c.url)).toBe(true);
  });

  it.each([
    [
      0,
      'PHP Developer with WooCommerce (f/m/x)',
      'Sii',
      'https://justjoin.it/job-offer/sii-php-developer-with-woocommerce-f-m-x--wroclaw-php',
    ],
    [
      2,
      'PHP Developer (k/m/d)',
      'Nexio Management Sp. z o. o.',
      'https://justjoin.it/job-offer/nexio-management-sp-z-o-o--php-developer-k-m-d--warszawa-php',
    ],
    [
      9,
      'Mid/Senior PHP Developer (Azure + Symfony/Laravel) | Global Marketing Platforms',
      'Polcode',
      'https://justjoin.it/job-offer/polcode-mid-senior-php-developer-azure-symfony-laravel-global-marketing-platforms-warszawa-php',
    ],
  ])('card %i: title, company and link', (index, title, company, url) => {
    expect(readAll(entry, base)[index]).toEqual({ title, company, url, appliedText: undefined });
  });

  it('takes the company, not the work mode, from cards with several paragraphs', () => {
    const companies = readAll(entry, base).map((c) => c.company);
    expect(companies).not.toContain('Hybrid');
    expect(companies).not.toContain('Remote');
    expect(companies.filter((c) => c === 'Rublon')).toHaveLength(2);
  });

  it('reads the native "Applied" marker, which has no text (2026-11-25)', () => {
    const card = findCards(document, entry, base)[1]!;
    card.insertAdjacentHTML(
      'beforeend',
      '<div class="MuiBox-root mui-1dvu7gh" role="img" aria-label="Applied"><div class="MuiBox-root mui-16adpat"></div></div>',
    );
    expect(readCard(card, entry, base)).toMatchObject({ company: 'Antal Sp. z o.o.', appliedText: '' });
  });

  it('ignores the extension’s own elements, including links to other offers', () => {
    const card = findCards(document, entry, base)[0]!;
    addOwnUi(card, '<p>Saved</p><h3><a href="/job-offer/other">Other</a></h3><div aria-label="Applied"></div>');
    const cards = findCards(document, entry, base);
    expect(cards).toHaveLength(20);
    expect(cards[0]).toBe(card);
    expect(readCard(card, entry, base)).toMatchObject({
      title: 'PHP Developer with WooCommerce (f/m/x)',
      company: 'Sii',
    });
    expect(readCard(card, entry, base).appliedText).toBeUndefined();
  });
});

describe('nofluffjobs.com list', () => {
  const entry = listSelectors(BUILTIN_PORTALS['nofluffjobs.com']!)!;
  const base = 'https://nofluffjobs.com/pl/PHP';
  beforeEach(() => load(fixture('nofluffjobs-list.html')));

  it('reads every offer, complete', () => {
    const cards = readAll(entry, base);
    expect(cards).toHaveLength(20);
    expect(cards.every((c) => c.title && c.company && c.url)).toBe(true);
  });

  it.each([
    [
      0,
      'Mid/Senior PHP Developer (Azure + Symfony/Laravel) | Global Marketing Platforms',
      'Polcode',
      'https://nofluffjobs.com/pl/job/mid-senior-php-developer-azure-symfony-laravel-global-marketing-platforms-polcode-remote',
    ],
    [
      8,
      'Backend Developer PHP',
      'Connectis_',
      'https://nofluffjobs.com/pl/job/backend-developer-php-connectis--gdansk',
    ],
    [17, 'PHP\\GO Developer', 'Innowise', 'https://nofluffjobs.com/pl/job/php-go-developer-innowise-remote'],
    [
      18,
      'Senior Backend Developer Magento',
      'PKO Finat Sp. z o.o.',
      'https://nofluffjobs.com/pl/job/senior-backend-developer-magento-pko-finat-warszawa',
    ],
  ])('card %i: title, the company rather than the location next to it, and link', (index, title, company, url) => {
    expect(readAll(entry, base)[index]).toEqual({ title, company, url, appliedText: undefined });
  });

  it('reads the native "applied" marker as shown to a logged-in user (2026-12-07)', () => {
    const card = findCards(document, entry, base)[4]!;
    card.firstElementChild!.insertAdjacentHTML(
      'beforeend',
      '<div class="tw-col-start-2 tw-flex tw-row-start-5 tw-text-teal tw-text-xs ng-star-inserted">' +
        '<inline-icon commonicon="check" class="common-icon"><svg class="inline-svg"><use href="#common-check"></use></svg></inline-icon>' +
        '<!----> Zaaplikowano <!----><!----></div>',
    );
    expect(readCard(card, entry, base)).toMatchObject({ company: 'Ideamotive', appliedText: 'Zaaplikowano' });
    expect(readCard(findCards(document, entry, base)[5]!, entry, base).appliedText).toBeUndefined();
  });
});

describe('theprotocol.it list', () => {
  const entry = listSelectors(BUILTIN_PORTALS['theprotocol.it']!)!;
  const base = 'https://theprotocol.it/filtry/php;t';
  beforeEach(() => load(fixture('theprotocol-list.html')));

  it('reads every offer, complete', () => {
    const cards = readAll(entry, base);
    expect(cards).toHaveLength(30);
    expect(cards.every((c) => c.title && c.company && c.url)).toBe(true);
  });

  it.each([
    [
      2,
      'Full Stack PHP Senior Developer',
      'Fundacja Rozwoju Przedsiębiorczości "Twój StartUp"',
      'https://theprotocol.it/szczegoly/praca/full-stack-php-senior-developer-warszawa-aleje-jerozolimskie-123a,oferta,01000000-4029-e663-2143-08df4002f71f',
    ],
    [
      4,
      'Team Leader PHP (K/M)',
      'TUZ UBEZPIECZENIA',
      'https://theprotocol.it/szczegoly/praca/team-leader-php-k-m-warszawa-woloska-22a,oferta,01000000-e959-15c2-d96e-08df4b01032e',
    ],
    [
      15,
      'Software Developer (PHP/.NET) | Information Security',
      'Simplicity Recruitment',
      'https://theprotocol.it/szczegoly/praca/software-developer-php-net-information-security-warszawa,oferta,01000000-0234-0966-b783-08df35025a1b',
    ],
  ])('card %i: title, company and the link without search parameters', (index, title, company, url) => {
    expect(readAll(entry, base)[index]).toEqual({ title, company, url, appliedText: undefined });
  });

  it('reads the native "applied" badge as shown to a logged-in user (2026-12-07)', () => {
    const card = findCards(document, entry, base)[0]!;
    card
      .querySelector("[data-test='text-jobTitle']")!
      .insertAdjacentHTML(
        'afterend',
        '<span aria-label="Badge informujący, że już aplikowałeś(-łaś) na tę ofertę" data-test="text-applied" class="a1ni0505"><svg></svg><span>applied</span></span>',
      );
    expect(readCard(card, entry, base)).toMatchObject({ title: 'PHP Developer (m/k)', appliedText: 'applied' });
    expect(readCard(findCards(document, entry, base)[1]!, entry, base).appliedText).toBeUndefined();
  });
});

describe('solid.jobs list', () => {
  const entry = listSelectors(BUILTIN_PORTALS['solid.jobs']!)!;

  it('reads every offer, complete', () => {
    load(fixture('solidjobs-list.html'));
    const cards = readAll(entry, 'https://solid.jobs/offers/it');
    expect(cards).toHaveLength(16);
    expect(cards.every((c) => c.title && c.company && c.url)).toBe(true);
  });

  it.each([
    [0, 'Power BI Specialist', 'Verita HR', 'https://solid.jobs/offer/34187/verita-hr-power-bi-specialist'],
    [
      7,
      'Programista AI (Java Developer)',
      'apreel',
      'https://solid.jobs/offer/35922/apreel-programista-ai-java-developer',
    ],
    [
      14,
      'Senior Backend Engineer Go (Identity & Access Management)',
      'Andersen Lab',
      'https://solid.jobs/offer/38465/andersen-lab-senior-backend-engineer-go-identity--access-management',
    ],
  ])('card %i: title, company and link', (index, title, company, url) => {
    load(fixture('solidjobs-list.html'));
    expect(readAll(entry, 'https://solid.jobs/offers/it')[index]).toEqual({
      title,
      company,
      url,
      appliedText: undefined,
    });
  });

  it('reads the similar offers on an offer page, but not the links to the previous and next offer', () => {
    load(fixture('solidjobs-offer.html'));
    const cards = readAll(entry, 'https://solid.jobs/offer/36276/teamquest-php-developer');
    expect(cards.filter((c) => c.title)).toEqual([
      {
        title: 'Programista PHP',
        company: 'TeamQuest',
        url: 'https://solid.jobs/offer/36271/teamquest-programista-php',
        appliedText: undefined,
      },
      {
        title: 'PHP Developer',
        company: 'TeamQuest',
        url: 'https://solid.jobs/offer/33139/teamquest-php-developer',
        appliedText: undefined,
      },
      {
        title: 'Programista PHP',
        company: 'TeamQuest',
        url: 'https://solid.jobs/offer/33134/teamquest-programista-php',
        appliedText: undefined,
      },
    ]);
    expect(cards.filter((c) => !c.title).every((c) => !c.company)).toBe(true);
  });
});

describe('bulldogjob list', () => {
  const entry = listSelectors(BUILTIN_PORTALS['bulldogjob.pl']!)!;
  const base = 'https://bulldogjob.pl/companies/jobs/s/skills,PHP';
  beforeEach(() => load(fixture('bulldogjob-list.html')));

  it('reads every offer, complete, and skips the other links to job lists', () => {
    expect(document.querySelectorAll("a[href*='/companies/jobs/']")).toHaveLength(18);
    const cards = readAll(entry, base);
    expect(cards).toHaveLength(16);
    expect(cards.every((c) => c.title && c.company && c.url)).toBe(true);
  });

  it.each([
    [
      3,
      'Staff Software Engineer',
      'ActiveCampaign',
      'https://bulldogjob.pl/companies/jobs/264756-staff-software-engineer-krakow-activecampaign',
    ],
    [
      5,
      'LLM Engineer',
      'DocPlanner – ZnanyLekarz',
      'https://bulldogjob.pl/companies/jobs/264205-llm-engineer-warsaw-docplanner-znanylekarz',
    ],
    [
      12,
      'Senior Fullstack Developer 2.0 (PHP + React + Cursor/Windsurf)',
      'Telemedi',
      'https://bulldogjob.pl/companies/jobs/260419-senior-fullstack-developer-2-0-php-react-cursor-windsurf-warszawa-telemedi',
    ],
  ])('card %i: title, company and link', (index, title, company, url) => {
    expect(readAll(entry, base)[index]).toEqual({ title, company, url, appliedText: undefined });
  });

  it('is the same on bulldogjob.com, the English version of the site', () => {
    expect(BUILTIN_PORTALS['bulldogjob.com']).toEqual(BUILTIN_PORTALS['bulldogjob.pl']);
  });
});

describe('indeed list', () => {
  const entry = listSelectors(BUILTIN_PORTALS['indeed.com']!)!;
  const base = 'https://pl.indeed.com/jobs?q=php&vjk=c43dad4a7e56e2f3';
  beforeEach(() => load(fixture('indeed-list.html')));

  it('reads every offer, complete, each with its own link', () => {
    const cards = readAll(entry, base);
    expect(cards).toHaveLength(15);
    expect(cards.every((c) => c.title && c.company && c.url)).toBe(true);
    expect(new Set(cards.map((c) => c.url)).size).toBe(15);
  });

  it.each([
    [0, 'Senior PHP Developer', 'Aspello', 'c43dad4a7e56e2f3'],
    [5, 'PHP Developer', 'ISPRO – Systemy Internetowe', null],
    [13, 'IT/PHP Developer', 'HRS IT Sp. z o.o.', null],
  ])('card %i: title, company and the link with the offer id', (index, title, company, jk) => {
    const card = readAll(entry, base)[index]!;
    expect(card).toMatchObject({ title, company, url: expect.stringContaining('https://pl.indeed.com/rc/clk?') });
    if (jk) expect(card.url).toContain(`jk=${jk}`);
  });

  it('skips the hidden card that links to an offer page directly', () => {
    expect(document.querySelector("a[href*='/viewjob?jk=0f1e2d3c4b5a6978']")).not.toBeNull();
    expect(readAll(entry, base).some((c) => c.url?.includes('0f1e2d3c4b5a6978'))).toBe(false);
  });
});

describe('closest: cards', () => {
  const entry: ListSelectors = {
    card: "closest:a[href*='/job-offer/']",
    title: 'h3',
    company: 'p:first-of-type',
    link: "h3 a[href*='/job-offer/']",
  };
  const base = 'https://justjoin.it/';
  const card = (slug: string, title: string, company: string) =>
    `<div class="card"><a href="/job-offer/${slug}?utm_source=x"></a><div><p>${company}</p><p>Remote</p><h3><a href="/job-offer/${slug}">${title}</a></h3></div></div>`;

  it('gives two cards for one offer listed in two sections', () => {
    load(
      `<body><section>${card('a', 'A', 'X')}${card('b', 'B', 'Y')}</section><aside>${card('a', 'A', 'X')}${card('c', 'C', 'Z')}</aside></body>`,
    );
    const cards = findCards(document, entry, base);
    expect(cards).toHaveLength(4);
    expect(cards.every((c) => c.classList.contains('card'))).toBe(true);
  });

  it('treats links that differ only in query parameters as one offer', () => {
    load(`<body><main>${card('a', 'A', 'X')}${card('b', 'B', 'Y')}</main></body>`);
    expect(findCards(document, entry, base).map((c) => readCard(c, entry, base))).toEqual([
      { title: 'A', company: 'X', url: 'https://justjoin.it/job-offer/a', appliedText: undefined },
      { title: 'B', company: 'Y', url: 'https://justjoin.it/job-offer/b', appliedText: undefined },
    ]);
  });

  it('tells apart offers that share a path and differ in the query, as on indeed', () => {
    const indeed: ListSelectors = {
      card: "closest:a[href*='/rc/clk']",
      title: 'h3',
      company: 'p',
      link: 'h3 a',
      applied: '.applied',
    };
    const offer = (jk: string, title: string) =>
      `<li><div><h3><a href="/rc/clk?jk=${jk}&utm_source=x">${title}</a></h3><p>Acme</p></div><span class="applied">Applied</span></li>`;
    load(`<body><ul>${offer('a1', 'PHP Developer')}${offer('b2', 'Tester')}</ul></body>`);
    const base = 'https://pl.indeed.com/jobs?q=php';
    expect(findCards(document, indeed, base).map((c) => readCard(c, indeed, base))).toEqual([
      { title: 'PHP Developer', company: 'Acme', url: 'https://pl.indeed.com/rc/clk?jk=a1', appliedText: 'Applied' },
      { title: 'Tester', company: 'Acme', url: 'https://pl.indeed.com/rc/clk?jk=b2', appliedText: 'Applied' },
    ]);
  });

  it('takes the smallest ancestor with title and company when the page has a single offer', () => {
    load(`<body><div id="app"><header>Logo</header><main>${card('a', 'A', 'X')}</main></div></body>`);
    const cards = findCards(document, entry, base);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.className).toBe('card');
  });

  it('finds no card for a single offer link without a title and company around it', () => {
    load('<body><nav><a href="/job-offer/a">Featured</a></nav></body>');
    expect(findCards(document, entry, base)).toEqual([]);
  });

  it('keeps a nested card only once, as its outer card', () => {
    load(
      `<body><main>${card('a', 'A', 'X')}<div class="card"><h3><a href="/job-offer/b">B</a></h3><p>Y</p></div></main></body>`,
    );
    expect(findCards(document, entry, base)).toHaveLength(2);
  });
});

describe('linkedin search results', () => {
  const { page, offers } = JSON.parse(fixture('linkedin-search-results-list.expected.json')) as {
    page: string;
    offers: { title: string; company: string }[];
  };
  // The fixture keeps the classes, not the stylesheet: this is the computed style of the hidden copy on linkedin.
  const srOnly =
    '<style>.i5ra2y { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0px, 0px, 0px, 0px); }</style>';

  it.each([
    ['the paragraph with both copies', 'p'],
    ['the visible copy', 'p > span:nth-of-type(2)'],
  ])(
    'reads the visible title, not the screen reader copy that says "Wybrano:" on the open offer, from %s (2026-12-06)',
    (_, title) => {
      load(fixture('linkedin-search-results-list.html').replace('</head>', `${srOnly}</head>`));
      const hidden = document.querySelector('.i5ra2y')!;
      hidden.textContent = `Wybrano: ${hidden.textContent}`;
      const entry: ListSelectors = {
        card: "[componentkey^='job-card-component-ref-']",
        title,
        company: 'div:nth-of-type(2) > p',
      };
      expect(readAll(entry, page).map(({ title, company }) => ({ title, company }))).toEqual(offers);
    },
  );

  describe('with the built-in entry', () => {
    const entry = listSelectors(BUILTIN_PORTALS['linkedin.com']!)!;
    beforeEach(() => load(fixture('linkedin-search-results-list.html').replace('</head>', `${srOnly}</head>`)));

    it('reads every offer, and no "applied" marker from "Wyświetlone", "Promowane", "Łatwe aplikowanie" or the date', () => {
      const cards = readAll(entry, page);
      expect(cards.map(({ title, company }) => ({ title, company }))).toEqual(offers);
      expect(cards.every((c) => c.appliedText === undefined)).toBe(true);
    });

    it.each(['Aplikowano', 'Applied'])(
      'reads the native "%s" marker, shown where "Wyświetlone" was (2026-12-08)',
      (word) => {
        const card = findCards(document, entry, page)[0]!;
        card.querySelector('figure + div > div:nth-of-type(2) p')!.textContent = word;
        expect(readCard(card, entry, page)).toMatchObject({ title: offers[0]!.title, appliedText: word });
      },
    );
  });

  it('reads nothing from a selector that finds the screen reader copy only', () => {
    load(fixture('linkedin-search-results-list.html').replace('</head>', `${srOnly}</head>`));
    const entry: ListSelectors = {
      card: "[componentkey^='job-card-component-ref-']",
      title: 'p > span:first-of-type',
      company: 'div:nth-of-type(2) > p',
    };
    expect(readAll(entry, page).map((card) => card.title)).toEqual(offers.map(() => ''));
  });
});

describe('plain card selector', () => {
  it('keeps only the outer card when the selector also matches inside it, as on linkedin', () => {
    load(
      '<body><div data-key="card-1"><div data-key="card-1"><p>A</p></div></div><div data-key="card-2"><div data-key="card-2"><p>B</p></div></div></body>',
    );
    const entry: ListSelectors = { card: "[data-key^='card-']", title: 'p', company: 'p' };
    expect(findCards(document, entry, 'https://example.com/').map((c) => c.parentElement!.localName)).toEqual([
      'body',
      'body',
    ]);
  });
});

describe('readCard', () => {
  const base = 'https://example.com/jobs';

  it('leaves a field empty when its selector finds nothing, rather than guess', () => {
    load(
      '<body><div class="card"><h3>PHP Developer</h3><span class="firm">Acme</span><a href="/o/1">Apply</a></div></body>',
    );
    const entry: ListSelectors = { card: '.card', title: 'h3', company: '.company', link: 'a.offer' };
    expect(readCard(findCards(document, entry, base)[0]!, entry, base)).toEqual({
      title: 'PHP Developer',
      company: '',
      url: undefined,
      appliedText: undefined,
    });
  });

  it('uses the card itself as the link when it is one', () => {
    load('<body><a class="card" href="/o/1?utm_campaign=x"><h3> PHP\n  Developer </h3><p>Acme</p></a></body>');
    const entry: ListSelectors = { card: '.card', title: 'h3', company: 'p' };
    expect(readCard(findCards(document, entry, base)[0]!, entry, base)).toMatchObject({
      title: 'PHP Developer',
      url: 'https://example.com/o/1',
    });
  });

  it.each([
    ['a logo', '<img class="logo" src="acme.png" alt=" Acme\n S.A. ">', 'Acme S.A.'],
    ['a logo without alternative text', '<img class="logo" src="acme.png">', ''],
    [
      'a wrapper of a logo, which has no text of its own',
      '<a class="logo" href="/firma/acme"><img alt="Acme"></a>',
      '',
    ],
  ])('reads the company from %s', (_, logo, company) => {
    load(`<body><div class="card"><h3>PHP Developer</h3>${logo}</div></body>`);
    const entry: ListSelectors = { card: '.card', title: 'h3', company: '.logo' };
    expect(readCard(findCards(document, entry, base)[0]!, entry, base).company).toBe(company);
  });

  it.each([
    ['clipped to nothing (bootstrap, tailwind)', 'position: absolute; clip: rect(0, 0, 0, 0)', 'PHP Developer'],
    ['clipped to a pixel', 'position: absolute; clip: rect(1px, 1px, 1px, 1px)', 'PHP Developer'],
    ['clipped by a path', 'position: absolute; clip-path: inset(50%)', 'PHP Developer'],
    ['positioned but not clipped, like a badge', 'position: absolute', 'New PHP Developer'],
    ['clipped without positioning, which does not clip', 'clip: rect(0, 0, 0, 0)', 'New PHP Developer'],
    ['clipped to its full size', 'position: absolute; clip: rect(0, 200px, 40px, 0)', 'New PHP Developer'],
    ['not displayed, like a copy for another screen size', 'display: none', 'PHP Developer'],
  ])('reads text %s as the user sees it', (_, style, title) => {
    load(
      `<head><style>.extra { ${style} }</style></head><body><div class="card"><h3><span class="extra">New</span> PHP Developer</h3><p>Acme</p></div></body>`,
    );
    const entry: ListSelectors = { card: '.card', title: 'h3', company: 'p' };
    expect(readCard(findCards(document, entry, base)[0]!, entry, base).title).toBe(title);
  });

  it.each([
    ['the word', '<span>Viewed</span>', '<span>Aplikowano</span>', 'Aplikowano'],
    ['the word in other letter case', '', '<span>APLIKOWANO</span>', 'APLIKOWANO'],
    ['the word without diacritics', '', '<span>Zaaplikowales</span>', 'Zaaplikowales'],
    ['the word with a date after it', '', '<span>Aplikowano 3 dni temu</span>', 'Aplikowano 3 dni temu'],
    [
      'the word with a date and time before it',
      '',
      '<span>12.10.2026, 10:45 Aplikowano</span>',
      '12.10.2026, 10:45 Aplikowano',
    ],
    ['the other word on the list', '', '<span>Applied</span>', 'Applied'],
    ['a phrase', '', '<span>Already applied</span>', 'Already applied'],
    ['an icon label', '', '<span aria-label="Applied"><svg></svg></span>', ''],
    ['nothing in a card with other texts only', '<span>Viewed</span>', '<span>Promoted</span>', undefined],
    ['nothing for the word inside a text', '', '<span>Not applied yet</span>', undefined],
    ['nothing for the word after a count of applicants', '', '<span>25 applied</span>', undefined],
    ['nothing for the word inside another word', '', '<span>Aplikowanoś</span>', undefined],
    ['nothing for the first word of a phrase', '', '<span>Already viewed</span>', undefined],
  ])('reads a marker told apart by its words: %s', (_, before, marker, appliedText) => {
    load(`<body><div class="card"><h3>PHP Developer</h3><p>Acme</p>${before}${marker}</div></body>`);
    const entry: ListSelectors = {
      card: '.card',
      title: 'h3',
      company: 'p',
      applied: 'span',
      appliedWords: ['Aplikowano', 'Zaaplikowałeś', 'Applied', 'Already applied'],
    };
    expect(readCard(findCards(document, entry, base)[0]!, entry, base).appliedText).toBe(appliedText);
  });

  it('reads neither the tooltip of an icon nor a script inside a field', () => {
    load(
      '<body><div class="card"><h3><a href="/o/1">PHP Developer<svg><title>Opens in a new tab</title></svg></a>' +
        '<script>track()</script></h3><p>Acme</p></div></body>',
    );
    const entry: ListSelectors = { card: '.card', title: 'h3', company: 'p' };
    expect(readCard(findCards(document, entry, base)[0]!, entry, base).title).toBe('PHP Developer');
  });

  it('reads a field that is not displayed as a whole, as the copy of a value for another screen size', () => {
    load('<body><div class="card"><h3>PHP Developer</h3><p style="display: none">Acme</p><p>Acme</p></div></body>');
    const entry: ListSelectors = { card: '.card', title: 'h3', company: 'p' };
    expect(readCard(findCards(document, entry, base)[0]!, entry, base).company).toBe('Acme');
  });

  it('reads a field that the card itself matches', () => {
    load('<body><h3 class="card" data-company="Acme">PHP Developer</h3></body>');
    const entry: ListSelectors = { card: '.card', title: '.card', company: 'p' };
    expect(readCard(findCards(document, entry, base)[0]!, entry, base).title).toBe('PHP Developer');
  });
});
