import { cardsAroundLinks } from '../extract/cards';
import { cleanText } from '../matching/normalize';
import { groupLinks, inDocumentOrder, type LinkGroup } from './links';
import { textElements } from './text';
import type { Confidence } from './types';
import { hasJobWord, pathWords, textTokens } from './vocabulary';

interface Parts {
  links: Element[];
  cards: Element[];
}

type OfferList = Parts & { confidence: Confidence };

interface Candidate {
  group: LinkGroup;
  cards: Element[];
  score: number;
}

export const MIN_OFFERS = 3;
/** Text elements beyond the link that make a card count in full: a title, a company, a place, a salary, a date. */
const RICH_CARD = 5;
/** A card with less than this share of the typical text is pagination or a banner, not an offer. */
export const MIN_TEXT_SHARE = 0.5;
/** How many words of a text its URL has to spell to be taken for its slug. */
export const SPELLED_WORDS = 2;

const PAGE_CHROME = 'nav, [role="navigation"], [role="banner"], [role="contentinfo"]';
const SECTIONING = 'article, section, main, aside';

function inPageChrome(link: Element): boolean {
  if (link.closest(PAGE_CHROME)) return true;
  // A header or footer inside an article belongs to that article, only a page-level one is chrome.
  const edge = link.closest('header, footer');
  return !!edge && !edge.parentElement?.closest(SECTIONING);
}

/** Tag and classes of a card, leaving out classes found on a single one of the cards, such as "job-123". */
function shapeOf(cards: Element[]): (card: Element) => string {
  const uses = new Map<string, number>();
  for (const card of cards) for (const name of new Set(card.classList)) uses.set(name, (uses.get(name) ?? 0) + 1);
  return (card) =>
    [card.localName, ...[...card.classList].filter((name) => (uses.get(name) ?? 0) > 1).sort()].join('.');
}

function sameShapeShare(cards: Element[]): number {
  const shape = shapeOf(cards);
  const counts = new Map<string, number>();
  for (const card of cards) counts.set(shape(card), (counts.get(shape(card)) ?? 0) + 1);
  return Math.max(...counts.values()) / cards.length;
}

const linkText = (link: Element) =>
  cleanText(link.textContent) || link.getAttribute('title') || link.getAttribute('aria-label') || '';

/** Offer URLs usually spell the title ("/php-developer-acme-123"), redirects and apply links do not ("/l/123"). */
function namesCard(card: Element, links: Element[], base: string): boolean {
  const words = new Set(textTokens(cleanText(card.textContent)));
  return links.some(
    (link) =>
      card.contains(link) &&
      pathWords(new URL(link.getAttribute('href')!, base)).filter((word) => words.has(word)).length >= SPELLED_WORDS,
  );
}

const share = <T>(items: T[], test: (item: T) => boolean) => items.filter(test).length / items.length;

/**
 * Menus, filters and footers can hold more links than the list, so a group scores by the text its cards hold
 * besides the link, then by whether the cards look alike and the links are outside page navigation, name jobs
 * and spell the words of their cards.
 */
function scoreGroup(group: LinkGroup, boundary: Element, base: string): Candidate | null {
  if (group.offers.size < MIN_OFFERS) return null;
  const cards = cardsAroundLinks(group.links, boundary, base);
  if (cards.length < MIN_OFFERS) return null;
  const content = cards.reduce((sum, card) => sum + Math.min(textElements(card).length - 1, RICH_CARD) / RICH_CARD, 0);
  if (content < 1) return null;
  const score =
    content *
    sameShapeShare(cards) *
    (1 - share(group.links, inPageChrome)) *
    (1 + share(group.links, (link) => hasJobWord(linkText(link)))) *
    (1 + share(cards, (card) => namesCard(card, group.links, base)));
  return score > 0 ? { group, cards, score } : null;
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/**
 * Some boards link offers in one list through two URL patterns (an offer page and a redirect to the employer), or
 * the pattern of a few offers differs. Links of another pattern join the list when they make cards next to the
 * list's cards, of the same shape and with about as much text, and leave the list's cards whole.
 */
function joiner(best: Candidate, boundary: Element, base: string) {
  const parents = new Set(best.cards.map((card) => card.parentElement!));
  const shape = shapeOf(best.cards);
  const shapes = new Set(best.cards.map(shape));
  const typical = median(best.cards.map((card) => textElements(card).length));
  const fits = (card: Element) =>
    parents.has(card.parentElement!) &&
    shapes.has(shape(card)) &&
    textElements(card).length >= MIN_TEXT_SHARE * typical;

  return (list: Parts, other: LinkGroup): Parts | null => {
    const inList = (link: Element) => [...parents].some((parent) => parent.contains(link));
    const inCard = (link: Element) => list.cards.some((card) => card.contains(link));
    if (!other.links.every((link) => inList(link) && !inCard(link))) return null;
    const links = inDocumentOrder([...list.links, ...other.links]);
    const cards = cardsAroundLinks(links, boundary, base);
    const added = cards.filter((card) => !list.cards.includes(card));
    return list.cards.every((card) => cards.includes(card)) && added.every(fits) ? { links, cards } : null;
  };
}

// Tuned on the job board fixtures.
function confidence(score: number, rival: number): Confidence {
  if (score >= 2 * rival) return 'high';
  return score >= 1.25 * rival ? 'medium' : 'low';
}

export function findOfferList(doc: Document, base: string): OfferList | null {
  const boundary = doc.body;
  const groups = groupLinks(doc, base);
  const ranked = groups
    .map((group) => scoreGroup(group, boundary, base))
    .filter((candidate) => candidate !== null)
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best) return null;

  const join = joiner(best, boundary, base);
  let list: Parts = { links: best.group.links, cards: best.cards };
  const joined = new Set([best.group]);
  for (const group of [...groups].sort((a, b) => b.offers.size - a.offers.size)) {
    const bigger = joined.has(group) ? null : join(list, group);
    if (!bigger) continue;
    list = bigger;
    joined.add(group);
  }
  // Links to employer profiles inside the offer cards are part of the list, not another list.
  const insideCards = (group: LinkGroup) => group.links.every((link) => list.cards.some((card) => card.contains(link)));
  const rival = ranked.find((candidate) => !joined.has(candidate.group) && !insideCards(candidate.group));
  return { ...list, confidence: confidence(best.score, rival?.score ?? 0) };
}
