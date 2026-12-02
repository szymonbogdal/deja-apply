// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { proposeOfferFields } from '@/lib/detect/offer-fields';
import { elementText, UI_ATTR } from '@/lib/extract/dom';
import { extractPageOffer } from '@/lib/extract/offer';

function load(html: string) {
  document.open();
  document.write(html);
  document.close();
}

const fixture = (name: string) => readFileSync(join(__dirname, '..', 'fixtures', name), 'utf8');

const textOf = (selector: string | undefined) =>
  selector === undefined
    ? undefined
    : elementText([...document.querySelectorAll(selector)].find((el) => el.checkVisibility()));

function propose(described: { title: string; company: string } | null = extractPageOffer(document, null)) {
  const fields = proposeOfferFields(document, described);
  return { title: textOf(fields.title), company: textOf(fields.company) };
}

describe('proposeOfferFields on real offer pages', () => {
  it('pracuj.pl: finds the title, but not the company heading that also holds "About the company" (2026-11-25)', () => {
    load(fixture('pracuj-offer.html'));
    expect(propose()).toEqual({ title: 'Backend Developer f/m', company: undefined });
  });

  it('justjoin.it: JSON-LD of two offers says nothing, so the visible heading is the title (2026-11-25)', () => {
    load(fixture('justjoin-offer.html'));
    expect(extractPageOffer(document, null)).toBeNull();
    expect(propose()).toEqual({ title: 'Senior Fullstack PHP Developer', company: undefined });
  });

  it('justjoin.it: with the offer described, finds the company heading too (2026-11-25)', () => {
    load(fixture('justjoin-offer.html'));
    expect(propose({ title: 'Senior Fullstack PHP Developer', company: 'P&P Solutions' })).toEqual({
      title: 'Senior Fullstack PHP Developer',
      company: 'P&P Solutions',
    });
  });
});

const offer = { title: 'PHP (Symfony) Developer', company: 'TeamQuest' };

describe('proposeOfferFields with the offer described', () => {
  it.each([
    [
      'the title when a sticky bar repeats it',
      `<div class="sticky"><span class="bar">PHP (Symfony) Developer</span></div>
       <h1 class="title">PHP (Symfony) Developer</h1><a class="company" href="/c/1">TeamQuest</a>`,
      offer,
    ],
    [
      'the title inside wrappers',
      `<header><div><h1><span class="name">PHP (Symfony) Developer</span></h1></div></header>
       <p><a class="company" href="/c/1">TeamQuest</a></p>`,
      offer,
    ],
    [
      'texts that differ in case and spacing only',
      `<h1>  PHP (symfony)
         Developer </h1><div class="company">TEAMQUEST</div>`,
      { title: 'PHP (symfony) Developer', company: 'TEAMQUEST' },
    ],
    [
      'the company from the alt text of its logo',
      `<h1>PHP (Symfony) Developer</h1><img class="logo" src="/logo.png" alt="TeamQuest">`,
      offer,
    ],
  ])('proposes %s', (_, body, expected) => {
    load(`<body>${body}</body>`);
    expect(propose(offer)).toEqual(expected);
  });

  it.each([
    ['a longer title', '<h1>Senior PHP (Symfony) Developer</h1>'],
    ['a title with more in it', '<h1>PHP (Symfony) Developer <small>Gdańsk</small></h1>'],
    ['a hidden copy', '<h1 style="display: none">PHP (Symfony) Developer</h1>'],
    ['DejaApply’s own panel', `<div ${UI_ATTR}><h1>PHP (Symfony) Developer</h1></div>`],
    ['another heading of the page', '<h1>Job offers in Gdańsk</h1>'],
  ])('proposes no title for %s', (_, body) => {
    load(`<body>${body}<p class="company">TeamQuest</p></body>`);
    expect(propose(offer)).toEqual({ title: undefined, company: 'TeamQuest' });
  });

  it('pracuj.pl: proposes the employer name, not the heading of the section about the company (2026-12-02)', () => {
    load(`<body><h1 data-test="text-positionName">PHP (Symfony) Developer</h1>
      <p data-test="text-employer-name">TeamQuest</p><a href="#about">O firmie</a>
      <section><h2 data-test="text-offer-section-title">TeamQuest</h2></section></body>`);
    const { company } = proposeOfferFields(document, offer);
    expect(document.querySelector(company!)).toBe(document.querySelector('p'));
  });

  it('proposes no company when only a link says more than its name', () => {
    load('<body><h1>PHP (Symfony) Developer</h1><a href="/c/1">Job offers TeamQuest</a></body>');
    expect(propose(offer).company).toBeUndefined();
  });
});

describe('proposeOfferFields without the offer described', () => {
  it.each([
    [
      'nofluffjobs.com, with a newsletter heading below (2026-12-02)',
      `<h1 class="tw-font-bold">Mid PHP Developer (k/m) - e-commerce / SaaS</h1>
       <section><h1 class="tw-uppercase">Otrzymuj dopasowane oferty pracy</h1></section>`,
    ],
    ['a hidden heading first', '<h1 style="display: none">Old offer</h1><h1>Mid PHP Developer</h1>'],
    ['an empty heading first', '<h1><img src="/logo.png" alt=""></h1><h1>Mid PHP Developer</h1>'],
  ])('takes the first visible heading with text for the title (%s)', (_, body) => {
    load(`<body><a class="company">Ideamotive</a>${body}</body>`);
    const { title, company } = propose(null);
    expect(title).toMatch(/^Mid PHP Developer/);
    expect(company).toBeUndefined();
  });

  it.each([
    ['no heading', '<h2>Mid PHP Developer</h2>'],
    ['an empty heading', '<h1><img src="/logo.png" alt=""></h1>'],
  ])('proposes nothing with %s', (_, body) => {
    load(`<body>${body}</body>`);
    expect(propose(null)).toEqual({ title: undefined, company: undefined });
  });
});
