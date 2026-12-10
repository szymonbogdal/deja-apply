// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { traitReader } from '@/lib/detect/traits';

const page = { base: 'https://jobs.example.com/praca/', known: new Set<string>() };

function traitsOfField(card: string, url = 'https://jobs.example.com/job/1') {
  document.body.innerHTML = `<ul><li>${card}</li></ul>`;
  const el = document.querySelector('.field')!;
  return traitReader([{ card: document.querySelector('li')!, url }], page)(el, 0);
}

describe('hints in class names, ids, test attributes and labels', () => {
  it.each([
    ['a title class', '<h3 class="field job-title">PHP Developer</h3>', 'titleHint'],
    ['a camel case title class', '<h3 class="field jobTitle">PHP Developer</h3>', 'titleHint'],
    ['a title class in snake case', '<a class="field offer_list_offer_title_link">PHP Developer</a>', 'titleHint'],
    ['a test attribute', '<h3 class="field" data-cy="title position on the listing">PHP Developer</h3>', 'titleHint'],
    ['a job name class', '<span class="field jobName">PHP Developer</span>', 'titleHint'],
    ['a company class', '<span class="field companyName">Acme</span>', 'companyHint'],
    [
      'a company class around the field',
      '<div class="employer-info"><span class="field">Acme</span></div>',
      'companyHint',
    ],
    ['a label before the field', '<span>Pracodawca:</span><span class="field">Acme</span>', 'companyHint'],
    ['a place class', '<span class="field company_location">Warszawa</span>', 'place'],
    ['a city class', '<span class="field city">Warszawa</span>', 'place'],
  ] as const)('reads %s', (_, card, trait) => {
    expect(traitsOfField(card)[trait]).toBe(1);
  });

  it.each([
    ['an opacity utility, which holds "city"', '<a class="field hover:opacity-80" href="/job/1">PHP Developer</a>'],
    ['a position utility', '<div class="position-relative"><span class="field">Acme</span></div>'],
    ['a subtitle class', '<span class="field card-subtitle">Acme</span>'],
    ['a word that holds "firm"', '<span class="field confirmed">Acme</span>'],
  ])('reads no hint from %s', (_, card) => {
    expect(traitsOfField(card)).toMatchObject({ titleHint: 0, companyHint: 0, place: 0 });
  });
});

describe('links of the card', () => {
  it.each([
    ['a path from the root', '/job/1'],
    ['a path relative to the list page', '../job/1'],
    ['a path relative to the list page, with a folder', 'oferty/1'],
  ])('knows the offer link written as %s', (_, href) => {
    const url = new URL(href, page.base).href;
    expect(traitsOfField(`<a class="field" href="${href}">PHP Developer</a>`, url).offerLink).toBe(1);
  });
});
