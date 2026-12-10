// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS, listSelectors, type ListSelectors } from '@/lib/config/portals';
import { findCards, readCard } from '@/lib/extract/cards';
import { UI_ATTR } from '@/lib/extract/dom';
import { fixture, load } from '../fixtures/load';

const readAll = (entry: ListSelectors, base: string) =>
  findCards(document, entry, base).map((card) => readCard(card, entry, base));

const builtIn = (domain: string) => listSelectors(BUILTIN_PORTALS[domain]!)!;

// The fixture keeps the classes, not the stylesheet: this is the computed style of the hidden copy on linkedin.
const LINKEDIN_SR_ONLY =
  '<style>.i5ra2y { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0px, 0px, 0px, 0px); }</style>';

interface Expected {
  page: string;
  offers: { title: string; company: string; url?: string }[];
}

function loadList(name: string): Expected {
  const html = fixture(`${name}-list.html`);
  load(name.startsWith('linkedin') ? html.replace('</head>', `${LINKEDIN_SR_ONLY}</head>`) : html);
  return JSON.parse(fixture(`${name}-list.expected.json`)) as Expected;
}

function addOwnUi(card: Element, html: string) {
  const ui = document.createElement('div');
  ui.setAttribute(UI_ATTR, '');
  ui.innerHTML = html;
  card.append(ui);
}

describe('built-in list configs on job boards (fixtures)', () => {
  it.each([
    ['pracuj', 'pracuj.pl'],
    ['justjoin', 'justjoin.it'],
    ['nofluffjobs', 'nofluffjobs.com'],
    ['theprotocol', 'theprotocol.it'],
    ['solidjobs', 'solid.jobs'],
    ['bulldogjob', 'bulldogjob.pl'],
    ['indeed', 'indeed.com'],
    ['linkedin-search-results', 'linkedin.com'],
  ])('%s: reads every offer, with links without tracking and no "applied" marker', (name, domain) => {
    const { page, offers } = loadList(name);
    expect(readAll(builtIn(domain), page)).toEqual(offers.map((offer) => ({ ...offer, appliedText: undefined })));
  });

  it('bulldogjob.com, the English version of the site, has the config of bulldogjob.pl', () => {
    expect(BUILTIN_PORTALS['bulldogjob.com']).toEqual(BUILTIN_PORTALS['bulldogjob.pl']);
  });

  it.each([
    [
      'pracuj.pl (2026-11-25)',
      'pracuj',
      'pracuj.pl',
      3,
      (card: Element) =>
        card.insertAdjacentHTML(
          'beforeend',
          '<div class="offer-tile_s5CP-" data-test="applied-text"><span>Zaaplikowano</span><svg aria-hidden="true"></svg></div>',
        ),
      'Zaaplikowano',
    ],
    [
      'justjoin.it, an icon without text (2026-11-25)',
      'justjoin',
      'justjoin.it',
      1,
      (card: Element) =>
        card.insertAdjacentHTML(
          'beforeend',
          '<div class="MuiBox-root mui-1dvu7gh" role="img" aria-label="Applied"><div class="MuiBox-root mui-16adpat"></div></div>',
        ),
      '',
    ],
    [
      'nofluffjobs.com (2026-12-07)',
      'nofluffjobs',
      'nofluffjobs.com',
      4,
      (card: Element) =>
        card.firstElementChild!.insertAdjacentHTML(
          'beforeend',
          '<div class="tw-col-start-2 tw-flex tw-row-start-5 tw-text-teal tw-text-xs ng-star-inserted">' +
            '<inline-icon commonicon="check" class="common-icon"><svg class="inline-svg"><use href="#common-check"></use></svg></inline-icon>' +
            '<!----> Zaaplikowano <!----><!----></div>',
        ),
      'Zaaplikowano',
    ],
    [
      'theprotocol.it, a badge (2026-12-07)',
      'theprotocol',
      'theprotocol.it',
      0,
      (card: Element) =>
        card
          .querySelector("[data-test='text-jobTitle']")!
          .insertAdjacentHTML(
            'afterend',
            '<span aria-label="Badge informujący, że już aplikowałeś(-łaś) na tę ofertę" data-test="text-applied" class="a1ni0505"><svg></svg><span>applied</span></span>',
          ),
      'applied',
    ],
  ])(
    'reads the native "applied" marker as shown to a logged-in user on %s',
    (_, name, domain, index, addMarker, text) => {
      const { page } = loadList(name);
      const entry = builtIn(domain);
      const cards = findCards(document, entry, page);
      addMarker(cards[index]!);
      expect(cards.map((card) => readCard(card, entry, page).appliedText)).toEqual(
        cards.map((_, i) => (i === index ? text : undefined)),
      );
    },
  );

  it('pracuj.pl: ignores the extension’s own elements', () => {
    const { page } = loadList('pracuj');
    const entry = builtIn('pracuj.pl');
    const card = findCards(document, entry, page)[0]!;
    addOwnUi(
      card,
      '<div data-test="default-offer"><span data-test="offer-title">Saved</span></div><span data-test="applied-text">Applied</span>',
    );
    expect(findCards(document, entry, page)).toHaveLength(14);
    expect(readCard(card, entry, page)).toMatchObject({ title: 'PHP Developer (m/k)', appliedText: undefined });
  });

  it('justjoin.it: ignores the extension’s own elements, including links to other offers', () => {
    const { page } = loadList('justjoin');
    const entry = builtIn('justjoin.it');
    const card = findCards(document, entry, page)[0]!;
    addOwnUi(card, '<p>Saved</p><h3><a href="/job-offer/other">Other</a></h3><div aria-label="Applied"></div>');
    const cards = findCards(document, entry, page);
    expect(cards).toHaveLength(20);
    expect(cards[0]).toBe(card);
    expect(readCard(card, entry, page)).toMatchObject({
      title: 'PHP Developer with WooCommerce (f/m/x)',
      company: 'Sii',
      appliedText: undefined,
    });
  });

  it('solid.jobs: reads the similar offers on an offer page, but not the links to the previous and next offer', () => {
    load(fixture('solidjobs-offer.html'));
    const cards = readAll(builtIn('solid.jobs'), 'https://solid.jobs/offer/36276/teamquest-php-developer');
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
  const { page, offers } = JSON.parse(fixture('linkedin-search-results-list.expected.json')) as Expected;

  it.each([
    ['the paragraph with both copies', 'p'],
    ['the visible copy', 'p > span:nth-of-type(2)'],
  ])(
    'reads the visible title, not the screen reader copy that says "Wybrano:" on the open offer, from %s (2026-12-06)',
    (_, title) => {
      loadList('linkedin-search-results');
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

  it.each(['Aplikowano', 'Applied'])(
    'reads the native "%s" marker with the built-in config, shown where "Wyświetlone" was (2026-12-08)',
    (word) => {
      loadList('linkedin-search-results');
      const entry = builtIn('linkedin.com');
      const card = findCards(document, entry, page)[0]!;
      card.querySelector('figure + div > div:nth-of-type(2) p')!.textContent = word;
      expect(readCard(card, entry, page)).toMatchObject({ title: offers[0]!.title, appliedText: word });
    },
  );

  it('reads nothing from a selector that finds the screen reader copy only', () => {
    loadList('linkedin-search-results');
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
