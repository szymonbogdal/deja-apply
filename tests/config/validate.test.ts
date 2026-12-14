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
    ['null', null, { problem: 'not-object' }],
    ['an array', [minimal], { problem: 'not-object' }],
    ['a string', '.offer', { problem: 'not-object' }],
    ['a missing card', { title: 'h3', company: 'p' }, { problem: 'required', field: 'card' }],
    ['a missing title', { card: '.c', company: 'p' }, { problem: 'required', field: 'title' }],
    ['a missing company', { card: '.c', title: 'h3' }, { problem: 'required', field: 'company' }],
    ['a link without the list', { link: 'a', offer: { apply: 'a' } }, { problem: 'required', field: 'card' }],
    ['a marker without the list', { applied: '.applied' }, { problem: 'required', field: 'title' }],
    ['marker words without the marker', { ...minimal, appliedWords: ['Applied'] }, { problem: 'applied-words-alone' }],
    ['an empty selector', { ...minimal, title: '' }, { problem: 'not-string', field: 'title' }],
    ['a blank selector', { ...minimal, company: '   ' }, { problem: 'not-string', field: 'company' }],
    ['a number', { ...minimal, title: 3 }, { problem: 'not-string', field: 'title' }],
    ['a list of selectors as an array', { ...minimal, title: ['h3', 'h4'] }, { problem: 'not-string', field: 'title' }],
    ['null in an optional field', { ...minimal, link: null }, { problem: 'not-string', field: 'link' }],
    ['invalid CSS', { ...minimal, title: 'h3[' }, { problem: 'invalid-selector', field: 'title', value: 'h3[' }],
    [
      'an unclosed string',
      { ...minimal, applied: "[aria-label='Applied]" },
      { problem: 'invalid-selector', field: 'applied', value: `[aria-label='Applied]` },
    ],
    [
      'a stray combinator',
      { ...minimal, company: '> p' },
      { problem: 'invalid-selector', field: 'company', value: '> p' },
    ],
    [
      'invalid CSS after closest:',
      { ...minimal, card: 'closest:a[href' },
      { problem: 'invalid-selector', field: 'card', value: 'a[href' },
    ],
    [
      'nothing after closest:',
      { ...minimal, card: 'closest:  ' },
      { problem: 'no-selector', field: 'card', value: 'closest:' },
    ],
    ['closest: in title', { ...minimal, title: 'closest:h3' }, { problem: 'closest-place', field: 'title' }],
    ['closest: in link', { ...minimal, link: 'closest:a' }, { problem: 'closest-place', field: 'link' }],
    [
      'nothing after own:',
      { offer: { title: 'own: ', company: 'h2', apply: 'a' } },
      { problem: 'no-selector', field: 'offer.title', value: 'own:' },
    ],
    [
      'invalid CSS after own:',
      { offer: { title: 'h1', company: 'own:h2[lang', apply: 'a' } },
      { problem: 'invalid-selector', field: 'offer.company', value: 'h2[lang' },
    ],
    ['own: in a list field', { ...minimal, company: 'own:.company' }, { problem: 'own-place', field: 'company' }],
    ['own: in card', { ...minimal, card: 'own:.offer' }, { problem: 'own-place', field: 'card' }],
    ['own: after closest:', { ...minimal, card: 'closest:own:a' }, { problem: 'own-place', field: 'card' }],
    ['own: in the "Apply" button', { offer: { apply: 'own:a' } }, { problem: 'own-place', field: 'offer.apply' }],
    [
      'closest: in the offer page',
      { ...minimal, offer: { title: 'closest:h1', company: 'h2' } },
      { problem: 'closest-place', field: 'offer.title' },
    ],
    [
      'an unknown field',
      { ...minimal, salary: '.salary' },
      { problem: 'unknown-field', field: 'salary', value: 'card, title, company, link, applied, appliedWords, offer' },
    ],
    [
      'a misspelled field',
      { ...minimal, compnay: 'p' },
      { problem: 'unknown-field', field: 'compnay', value: 'card, title, company, link, applied, appliedWords, offer' },
    ],
    [
      'a field in another letter case',
      { ...minimal, Title: 'h3' },
      { problem: 'unknown-field', field: 'Title', value: 'card, title, company, link, applied, appliedWords, offer' },
    ],
    [
      'basedOn, which only the local layer has',
      { ...minimal, basedOn: 'abc' },
      { problem: 'unknown-field', field: 'basedOn', value: 'card, title, company, link, applied, appliedWords, offer' },
    ],
    [
      'disabled next to selectors',
      { ...minimal, disabled: true },
      {
        problem: 'unknown-field',
        field: 'disabled',
        value: 'card, title, company, link, applied, appliedWords, offer',
      },
    ],
    ['offer as a string', { ...minimal, offer: 'h1' }, { problem: 'offer-not-object' }],
    ['offer as an array', { ...minimal, offer: ['h1', 'h2'] }, { problem: 'offer-not-object' }],
    [
      'an offer page without the "Apply" button',
      { ...minimal, offer: { title: 'h1', company: 'h2' } },
      { problem: 'required', field: 'offer.apply' },
    ],
    ['an empty offer', { offer: {} }, { problem: 'required', field: 'offer.apply' }],
    [
      'the "Apply" button with the title only',
      { offer: { title: 'h1', apply: 'a' } },
      { problem: 'required', field: 'offer.company' },
    ],
    [
      'the "Apply" button with the company only',
      { offer: { company: 'h2', apply: 'a' } },
      { problem: 'required', field: 'offer.title' },
    ],
    ['an empty "Apply" button', { offer: { apply: '' } }, { problem: 'not-string', field: 'offer.apply' }],
    [
      'invalid CSS in the "Apply" button',
      { offer: { apply: 'button[' } },
      { problem: 'invalid-selector', field: 'offer.apply', value: 'button[' },
    ],
    [
      'closest: in the "Apply" button',
      { offer: { apply: 'closest:a' } },
      { problem: 'closest-place', field: 'offer.apply' },
    ],
    [
      'invalid CSS in offer',
      { ...minimal, offer: { title: 'h1', company: 'h2::' } },
      { problem: 'invalid-selector', field: 'offer.company', value: 'h2::' },
    ],
    [
      'an unknown offer field',
      { ...minimal, offer: { title: 'h1', company: 'h2', link: 'a' } },
      { problem: 'unknown-field', field: 'offer.link', value: 'title, company, apply' },
    ],
  ])('rejects %s', (_, entry, error) => {
    expect(validatePortalEntry(entry)).toContainEqual(error);
  });

  it.each([
    ['a single word', 'Applied'],
    ['an empty list', []],
    ['an empty word', ['Applied', '']],
    ['a blank word', ['  ']],
    ['a number', [3]],
  ])('rejects %s as marker words', (_, appliedWords) => {
    expect(validatePortalEntry({ ...minimal, applied: 'p', appliedWords })).toContainEqual({
      problem: 'applied-words',
    });
  });

  it('reports every problem at once', () => {
    expect(validatePortalEntry({ card: 'closest:', title: 'h4[', extra: 1 })).toEqual([
      { problem: 'unknown-field', field: 'extra', value: 'card, title, company, link, applied, appliedWords, offer' },
      { problem: 'required', field: 'company' },
      { problem: 'no-selector', field: 'card', value: 'closest:' },
      { problem: 'invalid-selector', field: 'title', value: 'h4[' },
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
      { problem: 'domain-key', domain: 'https://rocketjobs.pl' },
      { problem: 'invalid-selector', field: 'title', value: 'h6[', domain: 'bulldogjob.pl' },
      { problem: 'not-object', domain: 'theprotocol.it' },
    ]);
  });

  it.each([
    ['a custom site', 'careers.acme.com', { disabled: true }, 'disabled-custom'],
    ['a subdomain of a built-in site', 'it.pracuj.pl', { disabled: true }, 'disabled-custom'],
    ['disabled: false', 'pracuj.pl', { disabled: false }, 'disabled'],
    ['disabled with selectors', 'pracuj.pl', { ...minimal, disabled: true }, 'disabled'],
    ['a non-string basedOn', 'pracuj.pl', { ...minimal, basedOn: 123 }, 'based-on'],
  ])('rejects %s', (_, domain, entry, problem) => {
    expect(parseLocalPortals({ [domain]: entry })).toEqual({ portals: {}, errors: [{ problem, domain }] });
  });

  it.each([null, [], 'pracuj.pl', 42])('rejects %j as a whole', (raw) => {
    expect(parseLocalPortals(raw)).toEqual({ portals: {}, errors: [{ problem: 'sites-not-object' }] });
  });

  it('keeps a site of offer pages only', () => {
    const raw = {
      'www.pracuj.pl': {},
      'careers.acme.com': { offer: { title: 'h1', company: '.employer', apply: 'a.apply' } },
    };
    expect(parseLocalPortals(raw)).toEqual({ portals: raw, errors: [] });
  });
});
