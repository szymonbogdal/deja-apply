// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { proposeApplyButton } from '@/lib/detect/apply-button';
import { isApplyLabel } from '@/lib/detect/vocabulary';
import { UI_ATTR } from '@/lib/extract/dom';

describe('isApplyLabel', () => {
  it.each([
    ['Aplikuj', 'pracuj.pl'],
    ['Aplikuj szybko', 'pracuj.pl, quick apply'],
    ['Apply', 'justjoin.it'],
    ['Easy Apply', 'linkedin.com'],
    ['Apply now', 'indeed.com'],
    ['Apply on company website', 'indeed.com'],
    ['Aplikuj teraz', 'nofluffjobs.com'],
    ['Aplikuj na stronie pracodawcy', 'pracuj.pl, external form'],
    ['Zaaplikuj', 'theprotocol.it'],
    ['Szybka aplikacja', 'olx.pl'],
    ['Wyślij CV', 'praca.pl'],
    ['WYŚLIJ APLIKACJĘ', 'upper case'],
    ['  Aplikuj  ›', 'an arrow and spaces'],
  ])('accepts “%s” (%s)', (label) => {
    expect(isApplyLabel(label)).toBe(true);
  });

  it.each([
    ['Apply filters', 'a filter button'],
    ['Aplikuj filtry', 'a filter button'],
    ['Zastosuj', 'applies a setting'],
    ['Applied', 'the “applied” marker'],
    ['Zaaplikowano', 'the “applied” marker'],
    ['Aplikowałeś 3 dni temu', 'the “applied” marker with a date'],
    ['Application sent', 'the confirmation'],
    ['Przejdź do panelu aplikowania', 'a skip link on pracuj.pl'],
    ['How to apply', 'a heading'],
    ['Apply to 10 similar jobs', 'a promotion'],
    ['Aplikacja mobilna', 'a link to the mobile app'],
    ['Kreator CV', 'a link to a CV builder'],
    ['Apple', 'a company'],
    ['', 'nothing'],
  ])('rejects “%s” (%s)', (label) => {
    expect(isApplyLabel(label)).toBe(false);
  });
});

const setBody = (html: string) => (document.body.innerHTML = html);

describe('proposeApplyButton', () => {
  it('pracuj.pl: the quick apply link, shown three times, one copy hidden (2026-11-30)', () => {
    const link = (hidden = false) =>
      `<a class="quick-apply_b1hld5dn _button_cdbaf_1" data-test="anchor-apply" href="https://www.pracuj.pl/aplikuj/php-senior-developer" title="Aplikuj na ogłoszenie" role="button"${hidden ? ' style="display: none"' : ''}>Aplikuj szybko</a>`;
    setBody(
      `<a class="ui_2fEp9" href="#offer-apply-panel">Przejdź do panelu aplikowania</a>
       <header>${link(true)}</header><main><h1>PHP Senior Developer</h1>${link()}</main><aside>${link()}</aside>
       <a data-test="linkCvCreator" href="https://cv.pracuj.pl/">Kreator CV</a>`,
    );
    expect(proposeApplyButton(document)).toBe("[data-test='anchor-apply']");
  });

  it('justjoin.it: every selector of the button also matches buttons of the same look (2026-11-30)', () => {
    const button = (text: string, variant: string, extra = '') =>
      `<button class="MuiButtonBase-root MuiButton-root MuiButton-solid MuiButton-${variant} mui-1c8e3pe" ${extra}><div class="MuiBox-root mui-sgqd20">${text}</div></button>`;
    setBody(
      `<form id="search-bar-form"><div class="MuiStack-root mui-1">${button('Search', 'solidGradient', 'id="searchbar-submit" type="submit"')}</div></form>
       <header><div class="MuiStack-root mui-2">${button('Log in', 'solidPrimary')}</div></header>
       <div class="MuiStack-root mui-14zr2vc"><h1>Lead Fullstack Engineer</h1>${button('Save', 'plain')}${button('Apply', 'solidGradient')}</div>
       <div class="MuiStack-root mui-v0muxc"><span>${button('Apply', 'solidGradient')}</span></div>`,
    );
    const selector = proposeApplyButton(document)!;
    expect(selector).toContain(':not(');
    expect([...document.querySelectorAll(selector)].map((el) => el.textContent)).toEqual(['Apply', 'Apply']);
  });

  it('takes the button, not the text inside it', () => {
    setBody(`<div><button data-test="apply"><span><i></i>Apply now</span></button></div>`);
    expect(proposeApplyButton(document)).toBe("[data-test='apply']");
  });

  it.each([
    ['only a filter button', `<button data-test="filters">Apply filters</button>`],
    ['the “applied” marker of an offer applied to', `<span data-test="applied-text">Zaaplikowano</span>`],
    ['“Apply” as plain text', `<p>Apply</p>`],
    ['a hidden button', `<button data-test="apply" style="display: none">Aplikuj</button>`],
    ['the extension’s own button', `<div ${UI_ATTR}><button data-test="apply">Apply</button></div>`],
  ])('proposes nothing for %s', (_, body) => {
    setBody(body);
    expect(proposeApplyButton(document)).toBeNull();
  });
});
