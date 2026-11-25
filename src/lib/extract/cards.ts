import type { PortalEntry } from '../config/portals';
import { cleanUrl } from '../matching/url';

export const UI_ATTR = 'data-deja-apply';

const CLOSEST_PREFIX = 'closest:';

export interface CardData {
  title: string;
  company: string;
  url?: string;
  appliedText?: string;
}

const cleanText = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

const isOwnUi = (el: Element) => !!el.closest(`[${UI_ATTR}]`);

function queryAll(root: ParentNode, selector: string): Element[] {
  return [...root.querySelectorAll(selector)].filter((el) => !isOwnUi(el));
}

function queryIn(container: Element, selector: string | undefined): Element | null {
  if (!selector) return null;
  if (container.matches(selector)) return container;
  return queryAll(container, selector)[0] ?? null;
}

function hrefOf(el: Element | null): string | null {
  if (!el) return null;
  const anchor = el.hasAttribute('href') ? el : (el.closest('[href]') ?? el.querySelector('[href]'));
  return anchor?.getAttribute('href') ?? null;
}

function offerKey(el: Element, base: string): string | null {
  const href = hrefOf(el);
  if (!href) return null;
  try {
    const url = new URL(href, base);
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}

function closestCards(root: Document | Element, selector: string, entry: PortalEntry, base: string): Element[] {
  const doc = root.nodeType === Node.DOCUMENT_NODE ? (root as Document) : (root as Element).ownerDocument;
  const boundary = root === doc ? doc.body : (root as Element);
  const isTop = (el: Element) => !el.parentElement || el.parentElement === boundary || el === doc.documentElement;
  const anchors = queryAll(root, selector);
  const keys = anchors.map((a, i) => offerKey(a, base) ?? `#${i}`);
  const onlyOneOffer = new Set(keys).size === 1;
  const holdsOtherOffer = (container: Element, key: string) =>
    anchors.some((a, i) => keys[i] !== key && container.contains(a));

  const cards = new Set<Element>();
  anchors.forEach((anchor, i) => {
    let card = anchor;
    while (!isTop(card) && !holdsOtherOffer(card.parentElement!, keys[i]!)) card = card.parentElement!;
    if (onlyOneOffer) {
      // Nothing stopped the climb at the body, so take the smallest ancestor with title and company.
      let small: Element | null = anchor;
      while (small && small !== boundary && !(queryIn(small, entry.title) && queryIn(small, entry.company))) {
        small = small.parentElement;
      }
      if (!small || small === boundary) return;
      card = small;
    }
    cards.add(card);
  });
  const list = [...cards];
  return list.filter((card) => !list.some((other) => other !== card && other.contains(card)));
}

export function findCards(root: Document | Element, entry: PortalEntry, base: string): Element[] {
  const card = entry.card.trim();
  if (card.startsWith(CLOSEST_PREFIX)) {
    return closestCards(root, card.slice(CLOSEST_PREFIX.length).trim(), entry, base);
  }
  return queryAll(root, card);
}

export function readCard(card: Element, entry: PortalEntry, base: string): CardData {
  const linkEl = queryIn(card, entry.link) ?? (card.matches('a[href]') ? card : null);
  const href = hrefOf(linkEl);
  const appliedEl = queryIn(card, entry.applied);
  return {
    title: cleanText(queryIn(card, entry.title)?.textContent),
    company: cleanText(queryIn(card, entry.company)?.textContent),
    url: (href && cleanUrl(href, base)) || undefined,
    appliedText: appliedEl ? cleanText(appliedEl.textContent) : undefined,
  };
}
