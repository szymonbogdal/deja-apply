// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { findCards, readCard } from '@/lib/extract/cards';
import { offerLinkSelector } from '@/lib/selectors/links';

const base = 'https://jobs.example.com/search?q=php';

const JOBS = ['php-developer', 'java-engineer', 'tester', 'data-analyst', 'devops-engineer'];

/** Loads cards and returns them with their offer links, marked with "data-offer" as the detection would find them. */
function cards(card: (job: string, i: number) => string, around = (list: string) => list) {
  const nav = '<nav><a href="/">Home</a><a href="/companies">Companies</a><a href="/saved">Saved jobs</a></nav>';
  document.body.innerHTML = `${nav}<main>${around(`<ul>${JOBS.map((job, i) => `<li>${card(job, i)}</li>`).join('')}</ul>`)}</main>`;
  const all = [...document.querySelectorAll('li')];
  return { cards: all, links: all.flatMap((li) => [...li.querySelectorAll('a[data-offer]')]) };
}

/** The URL each card gives through a config built on the selector. */
function urls(selector: string) {
  const entry = { card: `closest:${selector}`, link: selector, title: 'h3', company: 'p' };
  return findCards(document, entry, base).map((card) => readCard(card, entry, base).url);
}

const offerUrls = JOBS.map((job) => `https://jobs.example.com/job/${job}`);

describe('offerLinkSelector', () => {
  it('takes the path that offer links share', () => {
    const list = cards(
      (job) => `<a data-offer class="offer" href="/job/${job}?utm_source=list"><h3>${job}</h3></a><p>Acme</p>`,
    );
    const selector = offerLinkSelector(list.cards, list.links, base)!;
    expect(selector).toBe("a[href*='/job/']");
    expect(urls(selector)).toEqual(offerUrls);
  });

  it('a test attribute before the path', () => {
    const list = cards(
      (job) => `<a data-offer class="offer" data-test="offer-link" href="/job/${job}"><h3>${job}</h3></a>`,
    );
    expect(offerLinkSelector(list.cards, list.links, base)).toBe("[data-test='offer-link']");
  });

  it('no link of the menu, whose cards would be read as offers', () => {
    const list = cards(
      (job) => `<a data-offer class="offer" href="/job/${job}"><h3>${job}</h3></a>`,
      (ul) => `<a href="/job/all">All</a>${ul}`,
    );
    const selector = offerLinkSelector(list.cards, list.links, base)!;
    expect(selector).toBe('.offer');
    expect(urls(selector)).toEqual(offerUrls);
  });

  it('no link before the offer link in a card, which the URL would be read from', () => {
    const list = cards(
      (job, i) =>
        `<a href="/job/employer-${i}">Acme</a><a data-offer class="offer" href="/job/${job}"><h3>${job}</h3></a>`,
    );
    expect(urls(offerLinkSelector(list.cards, list.links, base)!)).toEqual(offerUrls);
  });

  it('joins the offer links of two patterns', () => {
    const list = cards((job, i) =>
      i < 3
        ? `<a data-offer href="/job/${job}"><h3>${job}</h3></a>`
        : `<div class="promoted"><a data-offer href="/promoted/${job}"><h3>${job}</h3></a></div>`,
    );
    const selector = offerLinkSelector(list.cards, list.links, base)!;
    expect(selector).toBe("a[href*='/job/'], a[href*='/promoted/']");
    expect(findCards(document, { card: `closest:${selector}`, title: 'h3', company: 'p' }, base)).toEqual(list.cards);
  });

  it('skips the query, which holds the search and tracking', () => {
    const list = cards((job) => `<a data-offer class="offer" href="/${job}?q=php&from=list"><h3>${job}</h3></a>`);
    expect(offerLinkSelector(list.cards, list.links, base)).toBe('.offer');
  });

  it('nothing without offer links in the cards', () => {
    const list = cards((job) => `<a data-offer class="offer" href="/job/${job}"><h3>${job}</h3></a>`);
    expect(offerLinkSelector(list.cards, [...document.querySelectorAll('nav a')], base)).toBeNull();
  });
});
