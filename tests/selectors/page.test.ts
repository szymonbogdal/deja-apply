// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { extractPageOffer } from '@/lib/extract/offer';
import { ownTextSelector, pageFieldSelector } from '@/lib/selectors/page';
import { fixture, load } from '../fixtures/load';

describe('pageFieldSelector: offer pages (fixtures)', () => {
  it('pracuj.pl: the test attributes of the title and the employer', () => {
    load(fixture('pracuj-offer.html'));
    expect(pageFieldSelector(document.querySelector('h1')!)).toBe("[data-test='text-positionName']");
    expect(pageFieldSelector(document.querySelector('h2')!)).toBe("[data-test='text-employerName']");
  });

  it('justjoin.it: fields that read the visible offer, not the one the page keeps hidden (2026-11-25)', () => {
    load(fixture('justjoin-offer.html'));
    const visible = [...document.querySelectorAll('main')].find((main) => main.checkVisibility())!;
    const title = pageFieldSelector(visible.querySelector('h1')!)!;
    const company = pageFieldSelector(visible.querySelector('h2')!)!;
    expect({ title, company }).toEqual({ title: 'h1', company: 'h2' });
    const entry = { offer: { title, company, apply: 'a.apply' } };
    expect(extractPageOffer(document, entry)).toEqual({
      title: 'Senior Fullstack PHP Developer',
      company: 'P&P Solutions',
    });
  });

  it('prefers a selector that matches the picked element alone', () => {
    load(
      '<body><main><h2>About</h2><div class="employer"><h2>Acme</h2><a href="/acme">Website</a></div></main></body>',
    );
    expect(pageFieldSelector(document.querySelector('.employer h2')!)).toBe('.employer > h2');
  });

  it('a logo, read by its alternative text', () => {
    load('<body><h1>QA</h1><img class="logo" src="acme.png" alt="Acme"></body>');
    expect(pageFieldSelector(document.querySelector('img')!)).toBe('.logo');
  });

  it('none for an element without text', () => {
    load('<body><h1>QA</h1><div class="logo"></div></body>');
    expect(pageFieldSelector(document.querySelector('.logo')!)).toBeNull();
  });
});

describe('ownTextSelector: a value next to its label in one element', () => {
  // theprotocol.it (2026-12-04): the employer link starts with a label, and React splits it with a comment.
  const theprotocol = (name: string) =>
    `<h1 data-test="text-offerTitle">PHP Developer (m/k)</h1><h2 data-test="text-offerEmployer">` +
    `<a aria-label="Link do firmy" data-test="anchor-company-link" href="/praca?kw=x">` +
    `<span>Firma<!-- -->: </span>${name}</a></h2>`;
  const read = (company: string) => extractPageOffer(document, { offer: { title: 'h1', company, apply: 'a' } });

  it('theprotocol.it: reads the employer without "Firma:", while the whole heading would read it too', () => {
    load(`<body>${theprotocol('UNITY-T GROUP sp. z o.o. sp.k.')}</body>`);
    const link = document.querySelector('a')!;
    const selector = ownTextSelector(link)!;
    expect(selector).toBe("own:[data-test='anchor-company-link']");
    expect(read(selector)?.company).toBe('UNITY-T GROUP sp. z o.o. sp.k.');
    expect(read(pageFieldSelector(link)!)?.company).toBe('Firma: UNITY-T GROUP sp. z o.o. sp.k.');
  });

  it('reads the visible offer, not the one the page keeps hidden', () => {
    load(
      `<body><div style="display: none">${theprotocol('Old Company')}</div><main>${theprotocol('Acme')}</main></body>`,
    );
    const selector = ownTextSelector(document.querySelector('main a')!)!;
    expect(read(selector)?.company).toBe('Acme');
  });

  it('reads the picked value, not another labelled one before it', () => {
    load('<body><h1>QA</h1><p class="hq"><b>HQ: </b>Warsaw</p><p class="employer"><b>Employer: </b>Acme</p></body>');
    const selector = ownTextSelector(document.querySelector('.employer')!)!;
    expect(read(selector)?.company).toBe('Acme');
  });

  it.each([
    ['only a label and a value in a child', '<p><b>Company: </b><span>Acme</span></p>', 'p'],
    ['an element without text', '<p><img alt="Acme"></p>', 'p'],
    ['a label alone', '<p><b>Company:</b> </p>', 'p'],
  ])('none for %s', (_, html, picked) => {
    load(`<body>${html}</body>`);
    expect(ownTextSelector(document.querySelector(picked)!)).toBeNull();
  });
});
