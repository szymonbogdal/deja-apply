import { describe, expect, it } from 'vitest';
import type { CalendarDate } from '@/lib/dates';
import { Matcher } from '@/lib/matching/matcher';
import { normalizeCompany, normalizeTitle } from '@/lib/matching/normalize';
import type { Application, CompanyAlias, MatchThresholds } from '@/lib/matching/types';

const day = (text: string) => text as CalendarDate;

let nextId = 0;

function app(company: string, title: string, extra: Partial<Application> = {}): Application {
  return {
    id: String(++nextId),
    company,
    companyKey: normalizeCompany(company),
    title,
    titleKey: normalizeTitle(title),
    status: 'applied',
    appliedAt: day('2026-11-01'),
    urls: [],
    source: 'manual',
    updatedAt: '2026-11-01T12:00:00.000Z',
    ...extra,
  };
}

const alias = (a: string, b: string): CompanyAlias => ({
  aliasKey: normalizeCompany(a),
  canonicalKey: normalizeCompany(b),
});

function matcher(apps: Application[], aliases: CompanyAlias[] = [], thresholds?: MatchThresholds) {
  return new Matcher(apps, aliases, thresholds);
}

describe('Matcher levels', () => {
  it.each([
    [
      'Ideamotive',
      'Mid PHP Developer (k/m) - e-commerce / SaaS',
      'Ideamotive',
      'Mid PHP Developer (k/m), e-commerce / SaaS',
    ],
    [
      'RANDLAB SOFTWARE sp. z o.o.',
      'Fullstack Developer – PHP / React (K/M/N)',
      'Randlab',
      'Fullstack Developer – PHP / React (K/M/N)',
    ],
    [
      'UPVANTA SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ',
      'Senior Full Stack Software Engineer (Drupal)',
      'Upvanta sp. z o.o.',
      'Senior Full Stack Software Engineer (Drupal)',
    ],
    ['UNITY-T GROUP sp. z o.o. sp.k.', 'PHP Developer (m/k)', 'Unity-T Group', 'PHP Developer (K/M/N)'],
    [
      'Lumicode Sp. z o.o. (Pentacomp Group)',
      'Fullstack Developer (PHP / Symfony / React)',
      'Lumicode',
      'Fullstack Developer - PHP, Symfony, React',
    ],
    ['Primesoft Polska Sp. z o.o.', 'PHP Developer', 'Primesoft', 'PHP Developer (k/m)'],
    ['emagine Polska', 'Développeur PHP', 'Emagine', 'Developpeur PHP'],
    ['Sii Polska', 'Java Developer', 'Sii', 'Java Developer'],
    ['Coalition Technologies', 'Magento Developer', 'Coalition', 'Magento Developer'],
    ['AB', 'PHP Developer', 'AB', 'PHP Developer'],
    ['Acme', 'C# Developer', 'ACME S.A.', 'C# Developer (k/m)'],
    ['Acme', 'Senior Backend Developer PHP Symfony', 'Acme', 'Senior Backend Developer (PHP, Symfony, AWS)'],
  ])('same-offer: %s / %s ↔ %s / %s', (company, title, offerCompany, offerTitle) => {
    const m = matcher([app(company, title)]).match({ company: offerCompany, title: offerTitle });
    expect(m?.level).toBe('same-offer');
    expect(m?.viaUrl).toBe(false);
  });

  it.each([
    [
      'Ideamotive',
      'Mid PHP Developer (k/m) - e-commerce / SaaS',
      'Ideamotive',
      'Senior PHP Developer (k/m), e-commerce / SaaS',
    ],
    ['SORIGO Sp. z o.o.', 'Fullstack PHP Developer / Developerka', 'Sorigo', 'PHP Developer / Developerka'],
    ['Acme', 'Senior Fullstack Developer', 'Acme', 'Fullstack Developer'],
  ])('likely-same: %s / %s ↔ %s / %s', (company, title, offerCompany, offerTitle) => {
    const m = matcher([app(company, title)]).match({ company: offerCompany, title: offerTitle });
    expect(m?.level).toBe('likely-same');
  });

  it.each([
    ['Ideamotive', 'Mid PHP Developer (k/m) - e-commerce / SaaS', 'Ideamotive', 'QA Automation Engineer'],
    ['Ideamotive', 'Mid PHP Developer (k/m) - e-commerce / SaaS', 'Ideamotive', 'Mid PHP Developer'],
    ['RUBLON sp. z o.o.', 'Programista PHP Laravel (k/m)', 'Rublon', 'Młodszy Programista PHP (k/m)'],
    ['Coalition Technologies', 'BigCommerce Developer', 'Coalition Technologies', 'Magento Developer'],
    ['Singu', 'Senior Fullstack Developer', 'SINGU', 'Tech lead (PHP+React)'],
    ['Acme', 'C++ Developer', 'Acme', 'C# Developer'],
    ['Acme', '.NET Developer', 'Acme', 'Java Developer'],
  ])('same-company: %s / %s ↔ %s / %s', (company, title, offerCompany, offerTitle) => {
    const m = matcher([app(company, title)]).match({ company: offerCompany, title: offerTitle });
    expect(m?.level).toBe('same-company');
  });

  it.each([
    ['Ideamotive', 'Mid PHP Developer', 'Other Company', 'Mid PHP Developer'],
    ['act digital', 'Drupal Software Engineer', 'act media', 'Drupal Software Engineer'],
    ['Sii Polska', 'Java Developer', 'Siili Solutions', 'Java Developer'],
    ['Randlab', 'PHP Developer', 'Rand', 'PHP Developer'],
    ['AB', 'PHP Developer', 'AB Group', 'PHP Developer'],
    ['Data', 'Data Engineer', 'Database Systems', 'Data Engineer'],
    ['emagine Polska', 'PHP Developer', 'emagine Consulting', 'PHP Developer'],
    ['IT Solutions', 'PHP Developer', 'IT', 'PHP Developer'],
    ['Randlab Software', 'PHP Developer', 'Software', 'PHP Developer'],
    ['Ideamotive', 'Mid PHP Developer', '', 'Mid PHP Developer'],
    ['Ideamotive', 'Mid PHP Developer', '   ', 'Mid PHP Developer'],
  ])('no match: %s / %s ↔ %j / %s', (company, title, offerCompany, offerTitle) => {
    expect(matcher([app(company, title)]).match({ company: offerCompany, title: offerTitle })).toBeNull();
  });

  it('does not match anything against an empty database', () => {
    expect(matcher([]).match({ company: 'Ideamotive', title: 'Mid PHP Developer' })).toBeNull();
  });

  it('lowers same-offer to likely-same when the seniority levels differ', () => {
    const lenient = { high: 0.7, low: 0.5 };
    const apps = [app('Ideamotive', 'Mid PHP Developer (k/m) - e-commerce / SaaS')];
    const senior = matcher(apps, [], lenient).match({
      company: 'Ideamotive',
      title: 'Senior PHP Developer (k/m), e-commerce / SaaS',
    });
    expect(senior?.similarity).toBeGreaterThanOrEqual(0.7);
    expect(senior?.level).toBe('likely-same');
    const sameLevel = matcher(apps, [], lenient).match({
      company: 'Ideamotive',
      title: 'Mid PHP Developer (k/m), e-commerce / SaaS / API',
    });
    expect(sameLevel?.level).toBe('same-offer');
  });

  it('treats two postings with the same company and title as the same offer', () => {
    const m = matcher([app('P&P Solutions', 'Drupal Developer')]).match({
      company: 'P&P Solutions',
      title: 'Drupal Developer',
      url: 'https://justjoin.it/job-offer/p-p-solutions-drupal-developer-warszawa-php-7f2b02d9',
    });
    expect(m?.level).toBe('same-offer');
  });

  it('matches only the company when the offer has no title', () => {
    const m = matcher([app('Ideamotive', 'Mid PHP Developer')]).match({ company: 'Ideamotive', title: '' });
    expect(m?.level).toBe('same-company');
    expect(m?.similarity).toBe(0);
  });

  it('treats identical title keys as similarity 1, even when empty', () => {
    const m = matcher([app('Foo', '(k/m)')]).match({ company: 'Foo', title: '' });
    expect(m?.level).toBe('same-offer');
    expect(m?.similarity).toBe(1);
  });

  it('respects custom thresholds', () => {
    const apps = [app('Ideamotive', 'Mid PHP Developer (k/m) - e-commerce / SaaS')];
    const offer = { company: 'Ideamotive', title: 'Mid PHP Developer' };
    expect(matcher(apps).match(offer)?.level).toBe('same-company');
    expect(matcher(apps, [], { high: 0.9, low: 0.5 }).match(offer)?.level).toBe('likely-same');
    expect(matcher(apps, [], { high: 0.5, low: 0.4 }).match(offer)?.level).toBe('same-offer');
  });
});

describe('Matcher best application', () => {
  it('prefers a higher level over a newer application', () => {
    const m = matcher([
      app('Acme', 'Java Developer', { appliedAt: day('2026-03-01') }),
      app('Acme', 'PHP Developer', { appliedAt: day('2026-01-01') }),
    ]).match({ company: 'Acme', title: 'PHP Developer' });
    expect(m?.best.title).toBe('PHP Developer');
  });

  it('prefers higher similarity within the same level', () => {
    const m = matcher([
      app('Acme', 'Java Developer Spring', { appliedAt: day('2026-03-01') }),
      app('Acme', 'Python Developer Django Flask', { appliedAt: day('2026-01-01') }),
    ]).match({ company: 'Acme', title: 'Python Developer' });
    expect(m?.level).toBe('same-company');
    expect(m?.best.title).toBe('Python Developer Django Flask');
  });

  it('prefers the newest application when everything else is equal', () => {
    const m = matcher([
      app('Acme', 'PHP Developer', { id: 'old', appliedAt: day('2026-01-01') }),
      app('Acme', 'PHP Developer', { id: 'new', appliedAt: day('2026-03-01') }),
      app('Acme', 'PHP Developer', {
        id: 'same-day',
        appliedAt: day('2026-03-01'),
        updatedAt: '2026-03-01T08:00:00.000Z',
      }),
    ]).match({ company: 'Acme', title: 'PHP Developer' });
    expect(m?.best.id).toBe('new');
  });

  it.each([
    [
      ['https://justjoin.it/job-offer/acme-php', 'https://nofluffjobs.com/pl/job/php-acme'],
      'https://justjoin.it/job-offer/acme-php',
    ],
    [['javascript:alert(1)', 'https://justjoin.it/job-offer/acme-php'], 'https://justjoin.it/job-offer/acme-php'],
    [['javascript:alert(1)', 'not a url'], undefined],
    [[], undefined],
  ])('links the best application to its first web address: %j', (urls, expected) => {
    const m = matcher([app('Acme', 'Java Developer', { urls })]).match({ company: 'Acme', title: 'PHP Developer' });
    expect(m?.level).toBe('same-company');
    expect(m?.best.url).toBe(expected);
  });
});

describe('Matcher companies', () => {
  it('lists all applications to the company, newest first', () => {
    const m = matcher([
      app('Acme', 'A', { appliedAt: day('2026-01-01') }),
      app('Acme sp. z o.o.', 'B', { appliedAt: day('2026-03-01') }),
      app('Acme Polska', 'C', { appliedAt: day('2026-02-01') }),
      app('Globex', 'D', { appliedAt: day('2026-04-01') }),
    ]).match({ company: 'ACME', title: 'X' });
    expect(m?.companyApps.map((a) => a.title)).toEqual(['B', 'C', 'A']);
  });

  it('follows company aliases', () => {
    const apps = [app('Ideamotive', 'Mid PHP Developer (k/m) - e-commerce / SaaS')];
    const m = matcher(apps, [alias('Hays', 'Ideamotive')]).match({
      company: 'Hays Poland sp. z o.o.',
      title: 'Mid PHP Developer - e-commerce / SaaS',
    });
    expect(m?.level).toBe('same-offer');
  });

  it('follows aliases in the other direction', () => {
    const apps = [app('Hays', 'Java Developer')];
    const m = matcher(apps, [alias('Hays', 'Ideamotive')]).match({ company: 'Ideamotive', title: 'Java Developer' });
    expect(m?.level).toBe('same-offer');
  });

  it('combines a name prefix with an alias', () => {
    const m = matcher(
      [app('RANDLAB SOFTWARE sp. z o.o.', 'PHP Developer'), app('Xyz', 'Go Developer')],
      [alias('Randlab Software', 'Xyz')],
    ).match({ company: 'Randlab', title: 'Go Developer' });
    expect(m?.level).toBe('same-offer');
    expect(m?.companyApps.map((a) => a.company).sort()).toEqual(['RANDLAB SOFTWARE sp. z o.o.', 'Xyz']);
  });

  it('does not connect companies through an alias of an unrelated company', () => {
    const m = matcher([app('Ideamotive', 'PHP Developer')], [alias('Hays', 'Antal')]).match({
      company: 'Hays',
      title: 'PHP Developer',
    });
    expect(m).toBeNull();
  });

  it('works with a cycle of aliases', () => {
    const m = matcher(
      [app('Hays', 'PHP Developer')],
      [alias('Hays', 'Ideamotive'), alias('Ideamotive', 'Antal'), alias('Antal', 'Hays')],
    ).match({ company: 'Antal', title: 'PHP Developer' });
    expect(m?.level).toBe('same-offer');
  });
});

describe('Matcher URL hits', () => {
  const pracujUrl =
    'https://www.pracuj.pl/praca/mid-php-developer-k-m-e-commerce-saas-warszawa-zlota-61,oferta,1005176960';
  const ideamotive = app('Ideamotive', 'Mid PHP Developer (k/m) - e-commerce / SaaS', { urls: [pracujUrl] });

  it('matches the stored URL despite tracking parameters', () => {
    const m = matcher([ideamotive]).match({ company: '', title: '', url: `${pracujUrl}?s=acd09a68#apply` });
    expect(m?.level).toBe('same-offer');
    expect(m?.viaUrl).toBe(true);
    expect(m?.similarity).toBe(1);
  });

  it.each([
    ['Ideamotive', 'Mid PHP Developer (k/m) - e-commerce / SaaS'],
    ['Ideamotive sp. z o.o.', 'Senior Go Developer'],
    ['', 'Anything'],
  ])('matches the URL when the company agrees or is unknown: %j / %s', (company, title) => {
    const m = matcher([ideamotive]).match({ company, title, url: pracujUrl });
    expect(m?.level).toBe('same-offer');
    expect(m?.viaUrl).toBe(true);
  });

  it('matches the URL through a name prefix and an alias', () => {
    const randlab = app('RANDLAB SOFTWARE sp. z o.o.', 'PHP Developer', { urls: ['https://example.com/job/1'] });
    expect(matcher([randlab]).match({ company: 'Randlab', title: '', url: 'https://example.com/job/1' })?.viaUrl).toBe(
      true,
    );
    const hays = app('Hays', 'PHP Developer', { urls: ['https://example.com/job/2'] });
    expect(
      matcher([hays], [alias('Hays', 'Ideamotive')]).match({
        company: 'Ideamotive',
        title: '',
        url: 'https://example.com/job/2',
      })?.viaUrl,
    ).toBe(true);
  });

  it('ignores the URL when the page names another company', () => {
    const m = matcher([ideamotive]).match({
      company: 'Totally Other Co',
      title: 'Senior Go Developer',
      url: pracujUrl,
    });
    expect(m).toBeNull();
  });

  it('falls back to the company match when a shared URL belongs to another company', () => {
    const form = 'https://ats.example.com/apply';
    const m = matcher([
      app('Acme', 'PHP Developer', { urls: [form], appliedAt: day('2026-03-01') }),
      app('Globex', 'Go Developer', { appliedAt: day('2026-01-01') }),
    ]).match({ company: 'Globex', title: 'Go Developer', url: form });
    expect(m?.viaUrl).toBe(false);
    expect(m?.best.company).toBe('Globex');
  });

  it('picks the newest application for a URL stored twice', () => {
    const m = matcher([
      app('Acme', 'PHP Developer', { id: 'old', urls: ['https://example.com/job'], appliedAt: day('2026-01-01') }),
      app('Acme', 'PHP Developer', { id: 'new', urls: ['https://example.com/job'], appliedAt: day('2026-03-01') }),
    ]).match({ company: '', title: '', url: 'https://example.com/job' });
    expect(m?.best.id).toBe('new');
  });

  it.each([
    'https://www.pracuj.pl/praca/mid-php-developer-k-m-e-commerce-saas-warszawa-zlota-61,oferta,1005176961',
    'https://it.pracuj.pl/praca/mid-php-developer-k-m-e-commerce-saas-warszawa-zlota-61,oferta,1005176960',
    'https://www.pracuj.pl/praca',
    'not a url',
  ])('does not match a different URL: %s', (url) => {
    expect(matcher([ideamotive]).match({ company: '', title: '', url })).toBeNull();
  });

  it('reports title similarity for a URL hit with a title', () => {
    const m = matcher([ideamotive]).match({ company: 'Ideamotive', title: 'Mid PHP Developer', url: pracujUrl });
    expect(m?.viaUrl).toBe(true);
    expect(m?.similarity).toBeCloseTo(0.5);
  });
});

describe('Matcher offers marked as not interested', () => {
  const skip = (company: string, title: string, extra: Partial<Application> = {}) =>
    app(company, title, { status: 'not-interested', ...extra });

  it.each([
    [
      'Ideamotive',
      'Mid PHP Developer (k/m) - e-commerce / SaaS',
      'Ideamotive',
      'Mid PHP Developer (k/m), e-commerce / SaaS',
    ],
    [
      'RANDLAB SOFTWARE sp. z o.o.',
      'Fullstack Developer – PHP / React (K/M/N)',
      'Randlab',
      'Fullstack Developer – PHP / React (K/M/N)',
    ],
    ['UNITY-T GROUP sp. z o.o. sp.k.', 'PHP Developer (m/k)', 'Unity-T Group', 'PHP Developer (K/M/N)'],
    ['Allegro', 'Senior Java Developer', 'ALLEGRO SP. Z O.O.', 'senior java developer'],
  ])('matches the same offer: %s / %s ↔ %s / %s', (company, title, offerCompany, offerTitle) => {
    const m = matcher([skip(company, title)]).match({ company: offerCompany, title: offerTitle });
    expect(m?.level).toBe('not-interested');
    expect(m?.best.title).toBe(title);
  });

  it('matches the same offer through a company alias', () => {
    const m = matcher([skip('Hays', 'Java Developer')], [alias('Hays', 'Ideamotive')]).match({
      company: 'Ideamotive',
      title: 'Java Developer',
    });
    expect(m?.level).toBe('not-interested');
  });

  it('matches the stored URL', () => {
    const url = 'https://justjoin.it/job-offer/acme-php-developer';
    const m = matcher([skip('Acme', 'PHP Developer', { urls: [url] })]).match({
      company: 'Acme',
      title: 'Backend Engineer',
      url: `${url}?utm_source=x`,
    });
    expect(m?.level).toBe('not-interested');
    expect(m?.viaUrl).toBe(true);
  });

  it.each([
    ['a likely-same title', 'Mid PHP Developer (k/m) - e-commerce / SaaS', 'Acme', 'Mid PHP Developer (k/m)'],
    ['another title', 'PHP Developer', 'Acme', 'Java Developer'],
    ['another seniority', 'Senior PHP Developer', 'Acme', 'Junior PHP Developer'],
    ['another company', 'PHP Developer', 'Globex', 'PHP Developer'],
    ['an empty title', 'PHP Developer', 'Acme', ''],
    ['an empty company', 'PHP Developer', '', 'PHP Developer'],
  ])('does not match %s', (_, title, offerCompany, offerTitle) => {
    expect(matcher([skip('Acme', title)]).match({ company: offerCompany, title: offerTitle })).toBeNull();
  });

  it('does not match its URL when the page names another company', () => {
    const url = 'https://ats.example.com/apply';
    const m = matcher([skip('Acme', 'PHP Developer', { urls: [url] })]).match({
      company: 'Globex',
      title: 'PHP Developer',
      url,
    });
    expect(m).toBeNull();
  });

  it('is left out of the applications to the company', () => {
    const m = matcher([
      skip('Acme', 'PHP Developer', { appliedAt: day('2026-03-01') }),
      app('Acme', 'Go Developer', { appliedAt: day('2026-01-01') }),
    ]).match({ company: 'Acme', title: 'Rust Developer' });
    expect(m?.level).toBe('same-company');
    expect(m?.best.title).toBe('Go Developer');
    expect(m?.companyApps.map((a) => a.title)).toEqual(['Go Developer']);
  });

  it('wins over a weaker match with an application', () => {
    const m = matcher([
      skip('Acme', 'PHP Developer', { appliedAt: day('2026-01-01') }),
      app('Acme', 'PHP Developer Symfony Laravel', { appliedAt: day('2026-03-01') }),
    ]).match({ company: 'Acme', title: 'PHP Developer' });
    expect(m?.level).toBe('not-interested');
    expect(m?.best.title).toBe('PHP Developer');
    expect(m?.companyApps.map((a) => a.title)).toEqual(['PHP Developer Symfony Laravel']);
  });

  it('loses to an application to the same offer', () => {
    const m = matcher([
      skip('Acme', 'PHP Developer', { appliedAt: day('2026-03-01') }),
      app('Acme', 'PHP Developer', { appliedAt: day('2026-01-01') }),
    ]).match({ company: 'Acme', title: 'PHP Developer' });
    expect(m?.level).toBe('same-offer');
    expect(m?.best.status).toBe('applied');
  });
});
