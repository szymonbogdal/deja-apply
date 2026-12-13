import { closestLink, type ListSelectors } from '../config/portals';
import { withoutLeadingDate } from '../dates';
import { words } from '../matching/normalize';
import type { OfferData } from '../matching/types';
import { cleanUrl, urlKey } from '../matching/url';
import { elementLabel, elementText, queryAll } from './dom';

export interface CardData extends OfferData {
  appliedText?: string;
}

function fieldMatches(container: Element, selector: string | undefined): Element[] {
  if (!selector) return [];
  return container.matches(selector) ? [container] : queryAll(container, selector);
}

export const fieldElement = (container: Element, selector: string | undefined): Element | null =>
  fieldMatches(container, selector)[0] ?? null;

export function saysMarkerWord(el: Element, markerWords: string[]): boolean {
  const label = words(withoutLeadingDate(elementLabel(el)));
  return markerWords.some((phrase) => {
    const parts = words(phrase);
    return parts.length > 0 && parts.every((part, i) => label[i] === part);
  });
}

export const markerElement = (card: Element, selector: string | undefined, markerWords?: string[]) =>
  fieldMatches(card, selector).find((el) => !markerWords || saysMarkerWord(el, markerWords)) ?? null;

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
  const link = closestLink(entry.card);
  return link === null ? outermost(queryAll(root, entry.card.trim())) : closestCards(root, link, entry, base);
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
