// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS, type PortalEntry } from '@/lib/config/portals';
import { looksLikeOfferPage } from '@/lib/detect/offer-page';

function page(heading: string) {
  document.body.innerHTML = heading ? `<main><h1>${heading}</h1></main>` : '<main><p>No heading</p></main>';
}

const NOFLUFFJOBS_BY_HREF: PortalEntry = {
  card: "closest:a[href*='/job/']",
  title: "[data-cy='title position on the job offer listing']",
  company: '.tw-row-start-4 > span:first-of-type',
  link: "a[href*='/job/']",
};

const BULLDOGJOB_BY_HREF: PortalEntry = {
  card: "closest:a[href*='/jobs/']",
  title: '.break-words',
  company: '.mt-2',
  link: "a[href*='/jobs/']",
};

const LINKEDIN_BY_CLASS: PortalEntry = {
  card: 'li[data-occludable-job-id]',
  title: 'strong',
  company: '.artdeco-entity-lockup__subtitle',
  link: 'a.job-card-container__link',
};

const PRACUJ = BUILTIN_PORTALS['pracuj.pl']!;
const JUSTJOIN = BUILTIN_PORTALS['justjoin.it']!;

function pracujCards(hrefs: string[]): string {
  return hrefs
    .map(
      (href) => `<div data-test="recommended-offer"><a data-test="link-offer-title" href="${href}">
        <h2 data-test="offer-title">PHP Developer</h2></a><h3 data-test="text-company-name">Acme</h3></div>`,
    )
    .join('');
}

function linkedinCards(hrefs: string[]): string {
  return hrefs
    .map(
      (href) => `<li data-occludable-job-id="1"><a class="job-card-container__link" href="${href}">
        <strong>Senior Java Developer</strong></a><div class="artdeco-entity-lockup__subtitle">Acme</div></li>`,
    )
    .join('');
}

const PRACUJ_SIMILAR = [
  'https://www.pracuj.pl/praca/php-developer-szczecin,oferta,1004512345',
  'https://www.pracuj.pl/praca/senior-backend-engineer-warszawa,oferta,1004598765?s=abc',
  '/praca/java-developer-krakow,oferta,1004533333',
];

describe('looksLikeOfferPage', () => {
  it.each([
    [
      'nofluffjobs offer',
      NOFLUFFJOBS_BY_HREF,
      'https://nofluffjobs.com/pl/job/php-software-enginner-regular-senior-spyrosoft-szczecin',
      'PHP Software Enginner (regular, senior)',
    ],
    [
      'nofluffjobs offer with a query',
      NOFLUFFJOBS_BY_HREF,
      'https://nofluffjobs.com/pl/job/senior-java-developer-acme-warszawa?utm_source=x',
      'Senior Java Developer',
    ],
    [
      'bulldogjob offer',
      BULLDOGJOB_BY_HREF,
      'https://bulldogjob.pl/companies/jobs/267459-php-developer-gdansk-teamquest',
      'PHP Developer',
    ],
    [
      'justjoin offer, link selector behind a descendant combinator',
      JUSTJOIN,
      'https://justjoin.it/job-offer/acme-senior-php-developer-warszawa-php',
      'Senior PHP Developer',
    ],
    [
      'Polish diacritics in the heading',
      NOFLUFFJOBS_BY_HREF,
      'https://nofluffjobs.com/pl/job/młodszy-specjalista-ds-wdrożeń-acme-łódź',
      'Młodszy specjalista ds. wdrożeń',
    ],
    [
      'a site set up only for its offer pages',
      {},
      'https://career.acme.com/jobs/senior-php-developer',
      'Senior PHP Developer',
    ],
  ])('%s', (_, entry, url, heading) => {
    page(heading);
    expect(looksLikeOfferPage(document, entry, url)).toBe(true);
  });

  it.each([
    ['nofluffjobs list of one technology', NOFLUFFJOBS_BY_HREF, 'https://nofluffjobs.com/pl/php', 'Praca PHP'],
    [
      'nofluffjobs list whose path spells the heading',
      NOFLUFFJOBS_BY_HREF,
      'https://nofluffjobs.com/pl/praca-zdalna/php',
      'Praca zdalna PHP',
    ],
    [
      'bulldogjob filtered list that shares the offer link shape',
      BULLDOGJOB_BY_HREF,
      'https://bulldogjob.pl/companies/jobs/s/city,Warszawa',
      'Oferty pracy IT Warszawa',
    ],
    [
      'offer link shape, but the heading is somewhere else',
      NOFLUFFJOBS_BY_HREF,
      'https://nofluffjobs.com/pl/job/abc-123',
      'Senior Java Developer',
    ],
    [
      'only one heading word in the URL',
      NOFLUFFJOBS_BY_HREF,
      'https://nofluffjobs.com/pl/job/php-acme',
      'PHP Engineer',
    ],
    ['no heading', NOFLUFFJOBS_BY_HREF, 'https://nofluffjobs.com/pl/job/senior-java-developer-acme', ''],
    [
      'the link selector does not use the href and no cards show the link shape',
      PRACUJ,
      'https://www.pracuj.pl/praca/backend-developer-f-m-warszawa,oferta,1005218760',
      'Backend Developer f/m',
    ],
    [
      'the heading words appear only in the query',
      NOFLUFFJOBS_BY_HREF,
      'https://nofluffjobs.com/pl/job/abc-123?q=senior-java-developer',
      'Senior Java Developer',
    ],
  ])('not: %s', (_, entry, url, heading) => {
    page(heading);
    expect(looksLikeOfferPage(document, entry, url)).toBe(false);
  });

  it.each([
    ["a[href*=',oferta,']", 'https://www.pracuj.pl/praca/backend-developer-warszawa,oferta,1005218760'],
    ["div.card > a[href*='/job/']", 'https://nofluffjobs.com/pl/job/backend-developer-acme'],
    ["h3 a[href*='/x/'] , a[href*='/job/']", 'https://nofluffjobs.com/pl/job/backend-developer-acme'],
    ["a[href^='/pl/job/']", 'https://nofluffjobs.com/pl/job/backend-developer-acme'],
  ])('reads the link part of %s', (link, url) => {
    page('Backend Developer');
    expect(looksLikeOfferPage(document, { card: 'li', title: 'h3', company: 'p', link }, url)).toBe(true);
  });

  it.each([
    [
      'pracuj offer with similar offers below',
      PRACUJ,
      'https://www.pracuj.pl/praca/backend-developer-f-m-warszawa,oferta,1005218760',
      'Backend Developer f/m',
      pracujCards(PRACUJ_SIMILAR),
      true,
    ],
    [
      'pracuj list whose path spells the heading',
      PRACUJ,
      'https://www.pracuj.pl/praca/php-developer;kw/warszawa;wp',
      'Praca PHP Developer Warszawa',
      pracujCards(PRACUJ_SIMILAR),
      false,
    ],
    [
      'linkedin list beside the open offer',
      LINKEDIN_BY_CLASS,
      'https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=senior%20java%20developer',
      'Senior Java Developer',
      linkedinCards([
        'https://www.linkedin.com/jobs/view/4012345678/',
        'https://www.linkedin.com/jobs/view/4012399999/',
        'https://www.linkedin.com/jobs/view/4012311111/',
      ]),
      false,
    ],
    [
      'only one similar offer, so no shape to learn',
      PRACUJ,
      'https://www.pracuj.pl/praca/backend-developer-f-m-warszawa,oferta,1005218760',
      'Backend Developer f/m',
      pracujCards(PRACUJ_SIMILAR.slice(0, 1)),
      false,
    ],
    [
      'similar offers that open on another site',
      PRACUJ,
      'https://www.pracuj.pl/praca/backend-developer-f-m-warszawa,oferta,1005218760',
      'Backend Developer f/m',
      pracujCards(
        PRACUJ_SIMILAR.map((href) =>
          new URL(href, 'https://www.pracuj.pl').href.replace('www.pracuj.pl', 'partner.example.com'),
        ),
      ),
      false,
    ],
    [
      'card links that share no part of the path',
      PRACUJ,
      'https://www.pracuj.pl/backend-developer-f-m-warszawa',
      'Backend Developer f/m',
      pracujCards(['/php-developer-szczecin', '/java-developer-krakow', '/go-developer-gdansk']),
      false,
    ],
  ])('compares the URL with the card links: %s', (_, entry, url, heading, cards, expected) => {
    document.body.innerHTML = `<main><h1>${heading}</h1></main><aside>${cards}</aside>`;
    expect(looksLikeOfferPage(document, entry, url)).toBe(expected);
  });

  it.each([
    ['article a[href]', 'a link selector that only needs an href'],
    ["a:not([href*='apply'])", 'a link selector that only leaves some hrefs out'],
  ])('not a list whose path spells its heading, with %s (%s)', (link) => {
    page('Praca PHP Developer');
    const entry = { card: `closest:${link}`, title: 'h3', company: 'p', link };
    expect(looksLikeOfferPage(document, entry, 'https://jobs.example.com/praca/php-developer')).toBe(false);
  });

  it('reads the first heading with text, past an empty one that holds a logo', () => {
    document.body.innerHTML =
      '<header><h1><img src="/logo.png" alt=""></h1></header><main><h1>Senior Java Developer</h1></main>';
    const url = 'https://nofluffjobs.com/pl/job/senior-java-developer-acme-warszawa';
    expect(looksLikeOfferPage(document, NOFLUFFJOBS_BY_HREF, url)).toBe(true);
  });

  it('does not throw on a selector the browser rejects', () => {
    page('Backend Developer');
    const entry = { card: 'li', title: 'h3', company: 'p', link: "a[href*='/job/'" };
    expect(looksLikeOfferPage(document, entry, 'https://nofluffjobs.com/pl/job/backend-developer-acme')).toBe(false);
  });
});
