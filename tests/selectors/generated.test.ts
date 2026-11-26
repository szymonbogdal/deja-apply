// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generatedClasses } from '@/lib/selectors/generated';

function load(html: string) {
  document.open();
  document.write(html);
  document.close();
}

const fixture = (name: string) => readFileSync(join(__dirname, '..', 'fixtures', name), 'utf8');

const classes = (names: string[]) => names.map((name) => `<i class="${name}"></i>`).join('');

describe('generated class names on job boards (fixtures)', () => {
  it.each([
    [
      'justjoin',
      ['mui-1srrdw5', 'mui-xhtnc1', 'mui-1um7fiy'],
      ['MuiBox-root', 'MuiStack-root', 'MuiIconButton-colorGhost', 'offer-card', 'offer_list_offer_title_link'],
    ],
    [
      'pracuj',
      [
        'offer-tile_VCUSe',
        'offer-tile_-oENp',
        'offer-tile_2X-BH',
        'offer-tile_ch1j8',
        'ui_VCdFc',
        '_iconButton_o5dee_1',
        '_typography--caption_1ywyd_1',
      ],
      ['hide-on-mobile', 'hide-on-desktop'],
    ],
    [
      'bulldogjob',
      ['JobListItem_item__fYh8y', 'JobListItem_item__title__278xz', 'JobListItem_item__save__fUrXG'],
      ['break-words', 'text-xxs', 'uppercase', 'mt-2'],
    ],
    [
      'indeed',
      ['css-1ac2h1w', 'eu4oa1w0', 'e37uo190', 'e1xnxm2i0', 'mosaic-provider-jobcards-1het13u'],
      [
        'jobTitle',
        'jcs-JobTitle',
        'job_seen_beacon',
        'resultContent',
        'company_location',
        'cardOutline',
        'slider_item',
      ],
    ],
    ['olx', ['css-1sw7q4x', 'css-1if4gbi-card-footer', 'luv8E'], ['jobs-ad-card']],
    [
      'jooble',
      ['rHG1ci', 'jA9gFS', 'dUatPc', 'wtCvxI', 'XEfYdx', 'BBEAHC', '_9q4Aij', '_0ng4na', 'Vk-5Da'],
      ['job_card_link', 'wrapper__new_tags_design', 'icon_gray_soft', 'caption', 'tag'],
    ],
    ['theprotocol', ['a4pzt2q', 'mips010', 'tico6j0', 'p17ye701', 'l1c07yeh'], []],
    ['nofluffjobs', ['ng-star-inserted'], ['posting-title__position', 'tw-truncate', 'toggle-favorite', 'common-icon']],
    [
      'solidjobs',
      [],
      ['offer-item-wrapper', 'font-weight-500', 'mat-mdc-tooltip-trigger', 'offer-inline-action', 'fa-buildings', 'h5'],
    ],
    [
      'linkedin',
      [],
      [
        'base-card',
        'base-search-card__title',
        'base-search-card__subtitle',
        'hidden-nested-link',
        'job-search-card__location',
      ],
    ],
    [
      'aplikuj',
      [],
      [
        'offer-card',
        'offer-header',
        'offer-company-name',
        'offer-card-labels-list-item--salary',
        'swiper-slide-next',
        'relative',
      ],
    ],
    [
      'praca-pl',
      [],
      ['listing-v2__item--highlight', 'listing-v2__title', 'listing-v2__employer', 'listing-v2__heading'],
    ],
  ])('%s', (name, generated, stable) => {
    load(fixture(`${name}-list.html`));
    const isGenerated = generatedClasses(document);
    const names = [...generated, ...stable];
    expect(names.filter((n) => document.getElementsByClassName(n).length === 0)).toEqual([]);
    expect(names.filter(isGenerated)).toEqual(generated);
  });

  it('takes the plain-letter hashes of a prefix that has other hashes (justjoin.it, indeed)', () => {
    load(fixture('justjoin-list.html'));
    expect(generatedClasses(document)('mui-dvwobi')).toBe(true);
    load(fixture('indeed-list.html'));
    expect(generatedClasses(document)('mosaic-provider-jobcards-fswglz')).toBe(true);
  });

  it('takes all bare short classes for hashes on a page where most of them are (theprotocol.it)', () => {
    load(fixture('theprotocol-list.html'));
    expect(['luaczaj', 'bldcnq5'].filter(generatedClasses(document))).toEqual(['luaczaj', 'bldcnq5']);
  });
});

describe('class names that must stay usable', () => {
  it.each([
    [
      'utility classes',
      [
        'flex',
        'relative',
        'absolute',
        'uppercase',
        'truncate',
        'rounded',
        'mb-1',
        'w-6',
        'h-100',
        'col-md-6',
        'text-neutral-800',
      ],
    ],
    ['BEM', ['card__title', 'card__title--large', 'offer-card__company', 'listing__item--featured']],
    ['camel case', ['jobTitle', 'companyName', 'JobCard', 'MuiTypography-body2', 'isActive']],
    ['snake case', ['job_title', 'company_name', 'offer_list_offer_title_link']],
    ['a word after a prefix shared with a hash', ['btn-primary', 'btn-1a2b3c4']],
  ])('%s', (_, names) => {
    document.body.innerHTML = classes(names);
    const isGenerated = generatedClasses(document);
    expect(names.filter(isGenerated)).toEqual(names.filter((n) => n === 'btn-1a2b3c4'));
  });

  it('does not take bare words for hashes on a page with a few hashes among them', () => {
    document.body.innerHTML = classes(['relative', 'absolute', 'uppercase', 'truncate', 'rounded', 'x1lliihq']);
    expect(['relative', 'uppercase'].filter(generatedClasses(document))).toEqual([]);
  });
});

describe('generated class names of CSS-in-JS libraries and CSS modules', () => {
  it.each([
    'css-1abc2de',
    'css-1if4gbi-card-footer',
    'sc-bdVaJa',
    'jsx-3456789012',
    'svelte-1k2l3m4',
    'jss123',
    'makeStyles-root-12',
    'ng-tns-c12-3',
    'Card_title__a1B2c',
    'title_Xy3Ab',
    'x1lliihq',
    'kJxdFgaB',
  ])('%s', (name) => {
    document.body.innerHTML = classes([name]);
    expect(generatedClasses(document)(name)).toBe(true);
  });
});
