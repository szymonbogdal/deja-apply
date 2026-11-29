// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS, type PortalEntry } from '@/lib/config/portals';
import { looksLikeOfferPage } from '@/lib/detect/offer-page';

function page(heading: string) {
  document.body.innerHTML = heading ? `<main><h1>${heading}</h1></main>` : '<main><p>No heading</p></main>';
}

const NOFLUFFJOBS: PortalEntry = {
  card: "closest:a[href*='/job/']",
  title: "[data-cy='title position on the job offer listing']",
  company: '.tw-row-start-4 > span:first-of-type',
  link: "a[href*='/job/']",
};

const BULLDOGJOB: PortalEntry = {
  card: "closest:a[href*='/jobs/']",
  title: '.break-words',
  company: '.mt-2',
  link: "a[href*='/jobs/']",
};

const PRACUJ = BUILTIN_PORTALS['pracuj.pl']!;
const JUSTJOIN = BUILTIN_PORTALS['justjoin.it']!;

describe('looksLikeOfferPage', () => {
  it.each([
    [
      'nofluffjobs offer',
      NOFLUFFJOBS,
      'https://nofluffjobs.com/pl/job/php-software-enginner-regular-senior-spyrosoft-szczecin',
      'PHP Software Enginner (regular, senior)',
    ],
    [
      'nofluffjobs offer with a query',
      NOFLUFFJOBS,
      'https://nofluffjobs.com/pl/job/senior-java-developer-acme-warszawa?utm_source=x',
      'Senior Java Developer',
    ],
    [
      'bulldogjob offer',
      BULLDOGJOB,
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
      NOFLUFFJOBS,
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
    ['nofluffjobs list of one technology', NOFLUFFJOBS, 'https://nofluffjobs.com/pl/php', 'Praca PHP'],
    [
      'nofluffjobs list whose path spells the heading',
      NOFLUFFJOBS,
      'https://nofluffjobs.com/pl/praca-zdalna/php',
      'Praca zdalna PHP',
    ],
    [
      'bulldogjob filtered list that shares the offer link shape',
      BULLDOGJOB,
      'https://bulldogjob.pl/companies/jobs/s/city,Warszawa',
      'Oferty pracy IT Warszawa',
    ],
    [
      'offer link shape, but the heading is somewhere else',
      NOFLUFFJOBS,
      'https://nofluffjobs.com/pl/job/abc-123',
      'Senior Java Developer',
    ],
    ['only one heading word in the URL', NOFLUFFJOBS, 'https://nofluffjobs.com/pl/job/php-acme', 'PHP Engineer'],
    ['no heading', NOFLUFFJOBS, 'https://nofluffjobs.com/pl/job/senior-java-developer-acme', ''],
    [
      'the link selector does not use the href, so the URL tells nothing',
      PRACUJ,
      'https://www.pracuj.pl/praca/backend-developer-f-m-warszawa,oferta,1005218760',
      'Backend Developer f/m',
    ],
    [
      'the heading words appear only in the query',
      NOFLUFFJOBS,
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

  it('does not throw on a selector the browser rejects', () => {
    page('Backend Developer');
    const entry = { card: 'li', title: 'h3', company: 'p', link: "a[href*='/job/'" };
    expect(looksLikeOfferPage(document, entry, 'https://nofluffjobs.com/pl/job/backend-developer-acme')).toBe(false);
  });
});
