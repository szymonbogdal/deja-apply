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

describe('nofluffjobs.com offer page (2026-12-07)', () => {
  const nofluffjobs = BUILTIN_PORTALS['nofluffjobs.com']!;

  it('reads the offer from its header, not from the similar offers below', () => {
    load(fixture('nofluffjobs-offer.html'));
    expect(document.querySelectorAll('a[nfj-postings-item]')).toHaveLength(3);
    expect(extractPageOffer(document, nofluffjobs)).toEqual({
      title: 'Senior PHP Software Engineer (Symfony)',
      company: 'Spyrosoft',
    });
  });

  it('finds no offer on the list', () => {
    load(fixture('nofluffjobs-list.html'));
    expect(extractPageOffer(document, nofluffjobs)).toBeNull();
  });
});

describe('theprotocol.it offer page (2026-12-07)', () => {
  const theprotocol = BUILTIN_PORTALS['theprotocol.it']!;

  it('reads the title from the header and the company without its label', () => {
    load(fixture('theprotocol-offer.html'));
    expect(document.querySelectorAll("[data-test='text-offerTitle']")).toHaveLength(2);
    expect(extractPageOffer(document, theprotocol)).toEqual({
      title: 'Senior Full Stack PHP Developer (AI Agents)',
      company: 'LANDINGI',
    });
  });

  it('finds every Apply button, also those in the offer summary and the bottom bar', () => {
    load(fixture('theprotocol-offer.html'));
    const buttons = [...document.querySelectorAll(theprotocol.offer!.apply)].map((b) => b.getAttribute('data-test'));
    expect(buttons.sort()).toEqual(['anchor-apply', 'anchor-apply', 'button-applyMobile', 'button-applyMobile']);
  });

  it('finds no offer on the list', () => {
    load(fixture('theprotocol-list.html'));
    expect(extractPageOffer(document, theprotocol)).toBeNull();
  });
});

describe('solid.jobs offer page (2026-12-07)', () => {
  const solidjobs = BUILTIN_PORTALS['solid.jobs']!;

  it('reads the offer from its header, not from the similar offers', () => {
    load(fixture('solidjobs-offer.html'));
    expect(extractPageOffer(document, solidjobs)).toEqual({ title: 'PHP Developer', company: 'TeamQuest' });
  });

  it('finds no offer on the list', () => {
    load(fixture('solidjobs-list.html'));
    expect(extractPageOffer(document, solidjobs)).toBeNull();
  });
});

describe('bulldogjob offer page (2026-12-07)', () => {
  const bulldogjob = BUILTIN_PORTALS['bulldogjob.pl']!;

  it('reads the offer from JSON-LD, not from the recommended offers below', () => {
    load(fixture('bulldogjob-offer.html'));
    expect(document.querySelectorAll('h3')).toHaveLength(3);
    expect(extractPageOffer(document, bulldogjob)).toEqual({
      title: 'Full Stack Agentic Developer',
      company: 'Telemedi',
    });
  });

  it('finds no offer on the list', () => {
    load(fixture('bulldogjob-list.html'));
    expect(extractPageOffer(document, bulldogjob)).toBeNull();
  });
});

describe('indeed offer (2026-12-08)', () => {
  const indeed = BUILTIN_PORTALS['indeed.com']!;
  const applyButtons = () =>
    [...document.querySelectorAll(indeed.offer!.apply)].map(
      (b) => `${b.localName}:${b.textContent!.replace(/\s+/g, ' ')}`,
    );

  it('reads the offer open beside the list, whose company links to its Indeed page', () => {
    load(fixture('indeed-list.html'));
    expect(extractPageOffer(document, indeed)).toEqual({ title: 'Senior PHP Developer', company: 'Aspello' });
    expect(applyButtons()).toEqual(['a:Aplikacja w witrynie firmy']);
  });

  it('reads a company without an Indeed page, and the "Apply with Indeed" link', () => {
    load(fixture('indeed-offer.html'));
    expect(document.querySelector("a[href*='/cmp/']")).toBeNull();
    expect(extractPageOffer(document, indeed)).toEqual({
      title: 'Senior PHP Backend Engineer',
      company: 'Jamworks Platform Ltd',
    });
    expect(applyButtons()).toEqual(['a:Aplikuj z Indeed']);
  });
});

describe('linkedin offer page (2026-12-08)', () => {
  const linkedin = BUILTIN_PORTALS['linkedin.com']!;
  const applyButtons = () => [...document.querySelectorAll(linkedin.offer!.apply)].map((b) => b.textContent);

  // LinkedIn puts the company name link inside the logo link with a script. An HTML parser would split the two
  // links and move the title, so the inner link is parsed under another tag and turned back into a link.
  function loadOffer() {
    load(fixture('linkedin-offer.html').replace(/<a( [^>]*>MOJAM)<\/a>/, '<x-link$1</x-link>'));
    const placeholder = document.querySelector('x-link')!;
    const link = document.createElement('a');
    for (const { name, value } of placeholder.attributes) link.setAttribute(name, value);
    link.append(...placeholder.childNodes);
    placeholder.replaceWith(link);
  }

  it('reads the title and the company from the top of the offer', () => {
    loadOffer();
    expect(extractPageOffer(document, linkedin)).toEqual({ title: 'SENIOR PHP ENGINEER', company: 'MOJAM' });
  });

  it('finds the link to the company site, and "Easy Apply" in its place', () => {
    loadOffer();
    expect(applyButtons()).toEqual(['Aplikuj']);
    document.querySelector("a[href*='/safety/go/']")!.replaceWith(
      Object.assign(document.createElement('div'), {
        innerHTML:
          '<button type="button" aria-label="Łatwo aplikuj na tę ofertę pracy."><span><svg id="inbug-fill-medium" aria-hidden="true"></svg><span>Łatwe aplikowanie</span></span></button>',
      }),
    );
    expect(applyButtons()).toEqual(['Łatwe aplikowanie']);
  });

  it('finds no offer and no Apply button on the list, although its "Easy Apply" badges have the same icon', () => {
    load(fixture('linkedin-search-results-list.html'));
    expect(document.querySelectorAll("svg[id^='inbug']")).toHaveLength(3);
    expect(extractPageOffer(document, linkedin)).toBeNull();
    expect(applyButtons()).toEqual([]);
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

describe('theprotocol.it offer page, where the company heading starts with a label (2026-12-04)', () => {
  // The page's markup, with React's comment that splits the label.
  const page = (name: string) =>
    `<body><h1 data-test="text-offerTitle">PHP Developer (m/k)</h1><h2 data-test="text-offerEmployer">` +
    `<a aria-label="Link do firmy" href="/praca?kw=x"><span>Firma<!-- -->: </span>${name}</a></h2></body>`;
  const entry = (company: string): PortalEntry => ({
    offer: { title: "[data-test='text-offerTitle']", company, apply: 'a' },
  });
  const title = 'PHP Developer (m/k)';

  it.each([
    ['UNITY-T GROUP sp. z o.o. sp.k.', 'UNITY-T GROUP sp. z o.o. sp.k.'],
    ['  Comarch\n  S.A. ', 'Comarch S.A.'],
    ['Wawel Service &amp; Synergy', 'Wawel Service & Synergy'],
  ])('reads %j without the label with own:', (name, company) => {
    load(page(name));
    expect(extractPageOffer(document, entry("own:[data-test='text-offerEmployer'] a"))).toEqual({ title, company });
  });

  it('reads own: with spaces around, as the config allows', () => {
    load(page('Acme'));
    expect(extractPageOffer(document, entry("  own:  [data-test='text-offerEmployer'] a "))?.company).toBe('Acme');
  });

  it('reads the label too without own:', () => {
    load(page('UNITY-T GROUP sp. z o.o. sp.k.'));
    expect(extractPageOffer(document, entry("[data-test='text-offerEmployer'] a"))?.company).toBe(
      'Firma: UNITY-T GROUP sp. z o.o. sp.k.',
    );
  });

  it.each([
    ['the element holds only the label', '<span>Firma: </span>'],
    ['the value sits in a child element', '<span>Firma: </span><b>Acme</b>'],
    ['the element is empty', ''],
  ])('finds no offer when %s', (_, content) => {
    load(`<body><h1 data-test="text-offerTitle">QA</h1><h2><a>${content}</a></h2></body>`);
    expect(extractPageOffer(document, entry('own:h2 a'))).toBeNull();
  });

  it('reads the own text of the first visible element only', () => {
    load(
      `<body><h1 data-test="text-offerTitle">QA</h1><div style="display: none"><h2><span>Firma: </span>Old</h2></div>` +
        `<h2><span>Firma: </span>Acme</h2></body>`,
    );
    expect(extractPageOffer(document, entry('own:h2'))).toEqual({ title: 'QA', company: 'Acme' });
  });
});
