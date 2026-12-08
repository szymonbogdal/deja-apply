// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS } from '@/lib/config/portals';
import { isPortalDomain, parseLocalPortals, validatePortalEntry } from '@/lib/config/validate';

const minimal = { card: '.offer', title: 'h3', company: '.company' };
// happy-dom caches a selector even when parsing it failed, so each invalid selector appears only once here.

describe('validatePortalEntry', () => {
  it.each(Object.entries(BUILTIN_PORTALS))('accepts the built-in entry of %s', (_, entry) => {
    expect(validatePortalEntry(entry)).toEqual([]);
  });

  it.each([
    ['only the required fields', minimal],
    [
      'every field',
      {
        ...minimal,
        link: 'a[href*="/job/"]',
        applied: '[aria-label="Applied"]',
        offer: { title: 'h1', company: 'h2', apply: "[data-test='apply-button']" },
      },
    ],
    ['closest: in card', { ...minimal, card: "closest:a[href*='/job-offer/']" }],
    ['closest: with spaces around the selector', { ...minimal, card: '  closest:   article a ' }],
    ['a selector list', { ...minimal, card: "[data-test='default-offer'], [data-test='recommended-offer']" }],
    ['attribute selectors with Polish text', { ...minimal, applied: "[aria-label='Zaaplikowano']" }],
    ['a marker told apart by its words', { ...minimal, applied: 'p', appliedWords: ['Aplikowano', 'Already applied'] }],
    ['pseudo-classes', { ...minimal, company: 'p:first-of-type', title: 'li:nth-child(2) > span' }],
    ['the :has() pseudo-class', { ...minimal, company: 'div:has(> h1) h2' }],
    ['a site of offer pages read from JSON-LD', {}],
    ['a site of offer pages with selectors', { offer: { title: 'h1', company: '.employer', apply: 'a.apply' } }],
    ['only the "Apply" button of offers read from JSON-LD', { offer: { apply: 'a.apply' } }],
    ['the "Apply" button next to the list', { ...minimal, offer: { apply: "button[aria-label='Aplikuj']" } }],
    [
      'own: in the offer page title and company',
      { offer: { title: 'own:h1', company: "  own: [data-test='text-offerEmployer'] a", apply: 'a.apply' } },
    ],
  ])('accepts %s', (_, entry) => {
    expect(validatePortalEntry(entry)).toEqual([]);
  });

  it.each([
    ['null', null, 'the config must be an object with selectors'],
    ['an array', [minimal], 'the config must be an object with selectors'],
    ['a string', '.offer', 'the config must be an object with selectors'],
    ['a missing card', { title: 'h3', company: 'p' }, '"card" is required'],
    ['a missing title', { card: '.c', company: 'p' }, '"title" is required'],
    ['a missing company', { card: '.c', title: 'h3' }, '"company" is required'],
    ['a link without the list', { link: 'a', offer: { apply: 'a' } }, '"card" is required'],
    ['a marker without the list', { applied: '.applied' }, '"title" is required'],
    [
      'marker words without the marker',
      { ...minimal, appliedWords: ['Applied'] },
      '"appliedWords": needs "applied", the selector of the elements they tell apart',
    ],
    ['an empty selector', { ...minimal, title: '' }, '"title": must be a non-empty string'],
    ['a blank selector', { ...minimal, company: '   ' }, '"company": must be a non-empty string'],
    ['a number', { ...minimal, title: 3 }, '"title": must be a non-empty string'],
    ['a list of selectors as an array', { ...minimal, title: ['h3', 'h4'] }, '"title": must be a non-empty string'],
    ['null in an optional field', { ...minimal, link: null }, '"link": must be a non-empty string'],
    ['invalid CSS', { ...minimal, title: 'h3[' }, '"title": invalid CSS selector "h3["'],
    [
      'an unclosed string',
      { ...minimal, applied: "[aria-label='Applied]" },
      `"applied": invalid CSS selector "[aria-label='Applied]"`,
    ],
    ['a stray combinator', { ...minimal, company: '> p' }, '"company": invalid CSS selector "> p"'],
    ['invalid CSS after closest:', { ...minimal, card: 'closest:a[href' }, '"card": invalid CSS selector "a[href"'],
    ['nothing after closest:', { ...minimal, card: 'closest:  ' }, '"card": a selector is missing after "closest:"'],
    ['closest: in title', { ...minimal, title: 'closest:h3' }, '"title": "closest:" is allowed only in "card"'],
    ['closest: in link', { ...minimal, link: 'closest:a' }, '"link": "closest:" is allowed only in "card"'],
    [
      'nothing after own:',
      { offer: { title: 'own: ', company: 'h2', apply: 'a' } },
      '"offer.title": a selector is missing after "own:"',
    ],
    [
      'invalid CSS after own:',
      { offer: { title: 'h1', company: 'own:h2[lang', apply: 'a' } },
      '"offer.company": invalid CSS selector "h2[lang"',
    ],
    [
      'own: in a list field',
      { ...minimal, company: 'own:.company' },
      '"company": "own:" is allowed only in "offer.title" and "offer.company"',
    ],
    [
      'own: in card',
      { ...minimal, card: 'own:.offer' },
      '"card": "own:" is allowed only in "offer.title" and "offer.company"',
    ],
    [
      'own: after closest:',
      { ...minimal, card: 'closest:own:a' },
      '"card": "own:" is allowed only in "offer.title" and "offer.company"',
    ],
    [
      'own: in the "Apply" button',
      { offer: { apply: 'own:a' } },
      '"offer.apply": "own:" is allowed only in "offer.title" and "offer.company"',
    ],
    [
      'closest: in the offer page',
      { ...minimal, offer: { title: 'closest:h1', company: 'h2' } },
      '"offer.title": "closest:" is allowed only in "card"',
    ],
    [
      'an unknown field',
      { ...minimal, salary: '.salary' },
      'unknown field "salary" (allowed: card, title, company, link, applied, appliedWords, offer)',
    ],
    [
      'a misspelled field',
      { ...minimal, compnay: 'p' },
      'unknown field "compnay" (allowed: card, title, company, link, applied, appliedWords, offer)',
    ],
    [
      'the prototype field casing',
      { ...minimal, Title: 'h3' },
      'unknown field "Title" (allowed: card, title, company, link, applied, appliedWords, offer)',
    ],
    [
      'basedOn, which only the local layer has',
      { ...minimal, basedOn: 'abc' },
      'unknown field "basedOn" (allowed: card, title, company, link, applied, appliedWords, offer)',
    ],
    [
      'disabled next to selectors',
      { ...minimal, disabled: true },
      'unknown field "disabled" (allowed: card, title, company, link, applied, appliedWords, offer)',
    ],
    [
      'offer as a string',
      { ...minimal, offer: 'h1' },
      '"offer" must be an object: { "title": …, "company": …, "apply": … }',
    ],
    [
      'offer as an array',
      { ...minimal, offer: ['h1', 'h2'] },
      '"offer" must be an object: { "title": …, "company": …, "apply": … }',
    ],
    [
      'an offer page without the "Apply" button',
      { ...minimal, offer: { title: 'h1', company: 'h2' } },
      '"offer.apply": is required',
    ],
    ['an empty offer', { offer: {} }, '"offer.apply": is required'],
    ['the "Apply" button with the title only', { offer: { title: 'h1', apply: 'a' } }, '"offer.company": is required'],
    [
      'the "Apply" button with the company only',
      { offer: { company: 'h2', apply: 'a' } },
      '"offer.title": is required',
    ],
    ['an empty "Apply" button', { offer: { apply: '' } }, '"offer.apply": must be a non-empty string'],
    [
      'invalid CSS in the "Apply" button',
      { offer: { apply: 'button[' } },
      '"offer.apply": invalid CSS selector "button["',
    ],
    [
      'closest: in the "Apply" button',
      { offer: { apply: 'closest:a' } },
      '"offer.apply": "closest:" is allowed only in "card"',
    ],
    [
      'invalid CSS in offer',
      { ...minimal, offer: { title: 'h1', company: 'h2::' } },
      '"offer.company": invalid CSS selector "h2::"',
    ],
    [
      'an unknown offer field',
      { ...minimal, offer: { title: 'h1', company: 'h2', link: 'a' } },
      '"offer": unknown field "link" (allowed: title, company, apply)',
    ],
  ])('rejects %s', (_, entry, error) => {
    expect(validatePortalEntry(entry)).toContain(error);
  });

  it.each([
    ['a single word', 'Applied'],
    ['an empty list', []],
    ['an empty word', ['Applied', '']],
    ['a blank word', ['  ']],
    ['a number', [3]],
  ])('rejects %s as marker words', (_, appliedWords) => {
    expect(validatePortalEntry({ ...minimal, applied: 'p', appliedWords })).toContain(
      '"appliedWords": must be a non-empty list of words, e.g. ["Applied"]',
    );
  });

  it('reports every problem at once', () => {
    expect(validatePortalEntry({ card: 'closest:', title: 'h4[', extra: 1 })).toEqual([
      'unknown field "extra" (allowed: card, title, company, link, applied, appliedWords, offer)',
      '"company" is required',
      '"card": a selector is missing after "closest:"',
      '"title": invalid CSS selector "h4["',
    ]);
  });

  it('checks only types and fields when given a selector check that accepts everything', () => {
    expect(validatePortalEntry({ ...minimal, title: 'h5[' }, () => true)).toEqual([]);
    expect(validatePortalEntry({ ...minimal, title: 'closest:h3' }, () => true)).toHaveLength(1);
  });
});

describe('isPortalDomain', () => {
  it.each([
    'pracuj.pl',
    'it.pracuj.pl',
    'justjoin.it',
    'nofluffjobs.com',
    'jobs.example.co.uk',
    'xn--rkfl-loa.pl',
    'my-jobs.io',
    'a1.b2.dev',
  ])('accepts %s', (domain) => expect(isPortalDomain(domain)).toBe(true));

  it.each([
    ['a URL', 'https://justjoin.it'],
    ['a path', 'justjoin.it/job-offers'],
    ['a port', 'justjoin.it:443'],
    ['a wildcard', '*.pracuj.pl'],
    ['a single label', 'localhost'],
    ['an IP address', '192.168.0.1'],
    ['upper case', 'JustJoin.it'],
    ['spaces', ' justjoin.it'],
    ['a trailing dot', 'justjoin.it.'],
    ['a leading dot', '.justjoin.it'],
    ['two dots in a row', 'justjoin..it'],
    ['a hyphen at the start of a label', '-jobs.pl'],
    ['a hyphen at the end of a label', 'jobs-.pl'],
    ['a one-letter top-level domain', 'jobs.p'],
    ['an underscore', 'my_jobs.pl'],
    ['diacritics', 'praca.żabka.pl'],
    ['an empty string', ''],
  ])('rejects %s', (_, domain) => {
    expect(isPortalDomain(domain)).toBe(false);
  });
});

describe('parseLocalPortals', () => {
  it('keeps valid entries with their basedOn', () => {
    const raw = {
      'nofluffjobs.com': minimal,
      'pracuj.pl': { ...minimal, basedOn: '1a2b3c4d' },
      'justjoin.it': { disabled: true, basedOn: 'ffffffff' },
    };
    expect(parseLocalPortals(raw)).toEqual({ portals: raw, errors: [] });
  });

  it('lowercases and trims domains', () => {
    expect(parseLocalPortals({ ' NoFluffJobs.com ': minimal }).portals).toEqual({ 'nofluffjobs.com': minimal });
  });

  it('keeps the valid entries next to broken ones', () => {
    const { portals, errors } = parseLocalPortals({
      'nofluffjobs.com': minimal,
      'https://rocketjobs.pl': minimal,
      'bulldogjob.pl': { ...minimal, title: 'h6[' },
      'theprotocol.it': 'h3',
    });
    expect(portals).toEqual({ 'nofluffjobs.com': minimal });
    expect(errors).toEqual([
      '"https://rocketjobs.pl": the key must be a bare domain, e.g. "justjoin.it", without https:// or a path.',
      '"bulldogjob.pl": "title": invalid CSS selector "h6[".',
      '"theprotocol.it": the config must be an object with selectors.',
    ]);
  });

  it.each([
    ['a custom site', 'careers.acme.com', { disabled: true }, 'only a built-in site can be disabled'],
    ['a subdomain of a built-in site', 'it.pracuj.pl', { disabled: true }, 'only a built-in site can be disabled'],
    ['disabled: false', 'pracuj.pl', { disabled: false }, '"disabled" must be true and come alone'],
    ['disabled with selectors', 'pracuj.pl', { ...minimal, disabled: true }, '"disabled" must be true and come alone'],
    ['a non-string basedOn', 'pracuj.pl', { ...minimal, basedOn: 123 }, '"basedOn" must be a string'],
  ])('rejects %s', (_, domain, entry, error) => {
    expect(parseLocalPortals({ [domain]: entry })).toEqual({ portals: {}, errors: [`"${domain}": ${error}.`] });
  });

  it.each([null, [], 'pracuj.pl', 42])('rejects %j as a whole', (raw) => {
    expect(parseLocalPortals(raw)).toEqual({ portals: {}, errors: ['must be an object: { "domain": { … } }.'] });
  });

  it('keeps a site of offer pages only', () => {
    const raw = {
      'www.pracuj.pl': {},
      'careers.acme.com': { offer: { title: 'h1', company: '.employer', apply: 'a.apply' } },
    };
    expect(parseLocalPortals(raw)).toEqual({ portals: raw, errors: [] });
  });

  it('reads the config saved by the prototype', () => {
    const prototype = {
      'it.pracuj.pl': {
        card: "[data-test='default-offer']",
        title: "[data-test='offer-title']",
        company: "[data-test='text-company-name']",
        link: "a[data-test='link-offer-title']",
        applied: "[data-test='applied-text']",
      },
    };
    expect(parseLocalPortals(prototype)).toEqual({ portals: prototype, errors: [] });
  });
});
