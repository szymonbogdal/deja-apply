import { CLOSEST_PREFIX, type ListSelectors } from '../config/portals';
import { withoutLeadingDate } from '../dates';
import { fold } from '../matching/normalize';
import { cleanUrl, urlKey } from '../matching/url';
import { elementLabel, elementText, queryAll } from './dom';

export interface CardData {
  title: string;
  company: string;
  url?: string;
  appliedText?: string;
}

export function fieldElement(container: Element, selector: string | undefined): Element | null {
  if (!selector) return null;
  if (container.matches(selector)) return container;
  return queryAll(container, selector)[0] ?? null;
}

const labelWords = (text: string) =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

export function saysMarkerWord(el: Element, words: string[]): boolean {
  const label = labelWords(withoutLeadingDate(elementLabel(el)));
  return words.some((word) => {
    const parts = labelWords(word);
    return parts.length > 0 && parts.every((part, i) => label[i] === part);
  });
}

export function markerElement(card: Element, selector: string | undefined, words?: string[]): Element | null {
  if (!words) return fieldElement(card, selector);
  if (!selector) return null;
  const found = card.matches(selector) ? [card] : queryAll(card, selector);
  return found.find((el) => saysMarkerWord(el, words)) ?? null;
}

function hrefOf(el: Element | null): string | null {
  if (!el) return null;
  const anchor = el.hasAttribute('href') ? el : (el.closest('[href]') ?? el.querySelector('[href]'));
  return anchor?.getAttribute('href') ?? null;
}

function offerKey(el: Element, base: string): string | null {
  const href = hrefOf(el);
  return href ? urlKey(href, base) : null;
}

export const outermost = (cards: Element[]) =>
  cards.filter((card) => !cards.some((other) => other !== card && other.contains(card)));

/** Climbs from each link to its largest ancestor that holds no link to another offer. */
export function cardsAroundLinks(links: Element[], boundary: Element, base: string): Element[] {
  const keys = links.map((link, i) => offerKey(link, base) ?? `#${i}`);
  const holdsOtherOffer = (container: Element, key: string) =>
    links.some((link, i) => keys[i] !== key && container.contains(link));
  const cards = new Set<Element>();
  links.forEach((link, i) => {
    let card = link;
    while (card.parentElement && card.parentElement !== boundary && !holdsOtherOffer(card.parentElement, keys[i]!)) {
      card = card.parentElement;
    }
    cards.add(card);
  });
  return outermost([...cards]);
}

/** Nothing stops the climb on a page with a single offer, so take the smallest ancestor with title and company. */
function singleOfferCards(links: Element[], boundary: Element, entry: ListSelectors): Element[] {
  const cards = links.map((link) => {
    let card: Element | null = link;
    while (card && card !== boundary && !(fieldElement(card, entry.title) && fieldElement(card, entry.company))) {
      card = card.parentElement;
    }
    return card === boundary ? null : card;
  });
  return outermost(cards.filter((card) => card !== null));
}

function closestCards(root: Document | Element, selector: string, entry: ListSelectors, base: string): Element[] {
  const boundary = root.nodeType === Node.DOCUMENT_NODE ? (root as Document).body : (root as Element);
  const links = queryAll(root, selector);
  const offers = new Set(links.map((link, i) => offerKey(link, base) ?? `#${i}`));
  if (offers.size === 1) return singleOfferCards(links, boundary, entry);
  return cardsAroundLinks(links, boundary, base);
}

export function findCards(root: Document | Element, entry: ListSelectors, base: string): Element[] {
  const card = entry.card.trim();
  if (card.startsWith(CLOSEST_PREFIX)) {
    return closestCards(root, card.slice(CLOSEST_PREFIX.length).trim(), entry, base);
  }
  return outermost(queryAll(root, card));
}

const linkElement = (card: Element, entry: ListSelectors) =>
  fieldElement(card, entry.link) ?? (card.matches('a[href]') ? card : null);

export function offerAnchor(card: Element, entry: ListSelectors): HTMLAnchorElement | null {
  const el = linkElement(card, entry) ?? fieldElement(card, entry.title);
  return el?.closest<HTMLAnchorElement>('a[href]') ?? el?.querySelector<HTMLAnchorElement>('a[href]') ?? null;
}

export function readCard(card: Element, entry: ListSelectors, base: string): CardData {
  const href = hrefOf(linkElement(card, entry));
  const appliedEl = markerElement(card, entry.applied, entry.appliedWords);
  return {
    title: elementText(fieldElement(card, entry.title)),
    company: elementText(fieldElement(card, entry.company)),
    url: (href && cleanUrl(href, base)) || undefined,
    appliedText: appliedEl ? elementText(appliedEl) : undefined,
  };
}
