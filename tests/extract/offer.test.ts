// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS, type PortalEntry } from '@/lib/config/portals';
import { UI_ATTR } from '@/lib/extract/dom';
import { extractPageOffer } from '@/lib/extract/offer';

function load(html: string) {
  document.open();
  document.write(html);
  document.close();
}

const fixture = (name: string) => readFileSync(join(__dirname, '..', 'fixtures', name), 'utf8');

const jsonLd = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

const posting = (title: string, hiringOrganization: unknown) => ({ '@type': 'JobPosting', title, hiringOrganization });

const pracuj = BUILTIN_PORTALS['pracuj.pl']!;
const justjoin = BUILTIN_PORTALS['justjoin.it']!;

describe('pracuj.pl offer page (2026-11-25)', () => {
  it('reads the offer from JSON-LD, where the company is plain text', () => {
    load(fixture('pracuj-offer.html'));
    expect(extractPageOffer(document, pracuj)).toEqual({ title: 'Backend Developer f/m', company: 'Beliani' });
  });

  it('has no offer selectors: the employer heading also holds the "About the company" link', () => {
    load(fixture('pracuj-offer.html'));
    expect(pracuj.offer?.title).toBeUndefined();
    expect(document.querySelector("[data-test='text-employerName']")!.textContent).toBe('BelianiAbout the company');
  });

  it('finds no offer on the list', () => {
    load(fixture('pracuj-list.html'));
    expect(extractPageOffer(document, pracuj)).toBeNull();
  });
});

describe('justjoin.it offer page reached without reloading (2026-11-25)', () => {
  const current = { title: 'Senior Fullstack PHP Developer', company: 'P&P Solutions' };

  it('reads the visible offer, not the previous one the page keeps hidden', () => {
    load(fixture('justjoin-offer.html'));
    expect(document.querySelectorAll('h1')).toHaveLength(2);
    expect(extractPageOffer(document, justjoin)).toEqual(current);
  });

  it('reads the visible offer when the hidden one comes first', () => {
    load(fixture('justjoin-offer.html'));
    const hidden = document.querySelector('div[style*="display: none"]')!;
    hidden.parentElement!.prepend(hidden);
    expect(extractPageOffer(document, justjoin)).toEqual(current);
  });

  it('reads a company whose heading is a link to its profile', () => {
    load(fixture('justjoin-offer.html'));
    const h2 = document.querySelector('main h2')!;
    h2.replaceWith(Object.assign(document.createElement('a'), { href: '/brands/story/pp' }));
    document.querySelector('main a[href="/brands/story/pp"]')!.append(h2);
    expect(extractPageOffer(document, justjoin)).toEqual(current);
  });

  it('does not take a hidden offer for the page, although its JSON-LD stays', () => {
    load(fixture('justjoin-offer.html'));
    document.querySelector('main')!.remove();
    document.body.insertAdjacentHTML('afterbegin', '<h1>Jobs PHP</h1>');
    expect(extractPageOffer(document, justjoin)).toBeNull();
  });

  it('does not fall back to JSON-LD, which describes every offer seen before', () => {
    load(fixture('justjoin-offer.html'));
    for (const el of document.querySelectorAll('main')) el.remove();
    expect(document.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(2);
    expect(extractPageOffer(document, justjoin)).toBeNull();
  });

  it('finds no offer on the list', () => {
    load(fixture('justjoin-list.html'));
    expect(extractPageOffer(document, justjoin)).toBeNull();
  });
});

describe('JSON-LD', () => {
  it.each([
    ['company as text', posting('PHP Developer', 'Ideamotive'), 'PHP Developer', 'Ideamotive'],
    [
      'company as an organization',
      posting('PHP Developer', { '@type': 'Organization', name: 'Ideamotive' }),
      'PHP Developer',
      'Ideamotive',
    ],
    ['company in a list', posting('PHP Developer', [{ name: 'Ideamotive' }]), 'PHP Developer', 'Ideamotive'],
    ['a list of nodes', [{ '@type': 'BreadcrumbList' }, posting('QA', 'Acme')], 'QA', 'Acme'],
    ['a @graph', { '@graph': [{ '@type': 'WebPage' }, posting('QA', 'Acme')] }, 'QA', 'Acme'],
    ['several types', { ...posting('QA', 'Acme'), '@type': ['JobPosting', 'Thing'] }, 'QA', 'Acme'],
    ['HTML entities', posting('R&amp;D Engineer', { name: 'Foo &amp; Bar' }), 'R&D Engineer', 'Foo & Bar'],
    [
      'extra whitespace',
      posting('  Senior\n  Java   Developer ', ' Acme\tS.A. '),
      'Senior Java Developer',
      'Acme S.A.',
    ],
  ])('reads %s', (_, data, title, company) => {
    load(`<head>${jsonLd(data)}</head><body></body>`);
    expect(extractPageOffer(document, null)).toEqual({ title, company });
  });

  it('skips scripts that are not valid JSON or describe something else', () => {
    load(
      `<head><script type="application/ld+json">{not json</script>${jsonLd({ '@type': 'CollectionPage' })}${jsonLd(posting('QA', 'Acme'))}</head>`,
    );
    expect(extractPageOffer(document, null)).toEqual({ title: 'QA', company: 'Acme' });
  });

  it('reads one offer described twice', () => {
    load(`<head>${jsonLd(posting('QA', 'Acme'))}</head><body>${jsonLd([posting('QA', { name: 'Acme' })])}</body>`);
    expect(extractPageOffer(document, null)).toEqual({ title: 'QA', company: 'Acme' });
  });

  it.each([
    ['two different offers', `${jsonLd(posting('QA', 'Acme'))}${jsonLd(posting('Java Developer', 'Acme'))}`],
    ['no company', jsonLd(posting('QA', ''))],
    ['a company without a name', jsonLd(posting('QA', { '@type': 'Organization' }))],
    ['no title', jsonLd({ '@type': 'JobPosting', hiringOrganization: 'Acme' })],
    ['a title that is not text', jsonLd(posting(42 as unknown as string, 'Acme'))],
    ['only whitespace', jsonLd(posting(' ', ' '))],
    ['no JobPosting', jsonLd({ '@type': 'Organization', name: 'Acme' })],
    ['nothing', ''],
  ])('finds no offer in %s', (_, scripts) => {
    load(`<head>${scripts}</head><body><h1>QA</h1></body>`);
    expect(extractPageOffer(document, null)).toBeNull();
  });
});

describe('offer selectors', () => {
  const entry: PortalEntry = {
    card: '.card',
    title: '.t',
    company: '.c',
    offer: { title: 'h1', company: '.employer', apply: 'a.apply' },
  };

  it('need both fields, and take nothing from JSON-LD', () => {
    load(`<head>${jsonLd(posting('QA', 'Acme'))}</head><body><h1>QA</h1></body>`);
    expect(extractPageOffer(document, entry)).toBeNull();
  });

  it('without the title and the company leave the offer to JSON-LD, also when the "Apply" button is set', () => {
    load(`<head>${jsonLd(posting('QA', 'Acme'))}</head><body><h1>Other</h1><button>Apply</button></body>`);
    expect(extractPageOffer(document, { offer: { apply: 'button' } })).toEqual({ title: 'QA', company: 'Acme' });
  });

  it('skip the extension’s own elements', () => {
    load(
      `<body><div ${UI_ATTR}><h1>Saved</h1><p class="employer">Mine</p></div><h1>QA</h1><p class="employer">Acme</p></body>`,
    );
    expect(extractPageOffer(document, entry)).toEqual({ title: 'QA', company: 'Acme' });
  });
});
