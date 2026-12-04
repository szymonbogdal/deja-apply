import { CLOSEST_PREFIX, type ListSelectors } from '../config/portals';
import { cardsAroundLinks, findCards } from '../extract/cards';
import { queryAll } from '../extract/dom';
import { cleanUrl } from '../matching/url';
import { cardSelector } from '../selectors/cards';
import { fieldSelector } from '../selectors/fields';
import { offerLinkSelector } from '../selectors/links';
import { groupLinks } from './links';
import { repeatedCards } from './repeats';
import { textElements } from './text';
import type { DetectedOffer, ListDetection } from './types';

/** Without a detected company the entry is incomplete: the user has to point at the company first. */
type ProposedEntry = Omit<ListSelectors, 'company'> & { company?: string };

const offerLinks = ({ card, url }: DetectedOffer, base: string) =>
  [card, ...card.querySelectorAll('[href]')].filter(
    (el) => el.hasAttribute('href') && cleanUrl(el.getAttribute('href')!, base) === url,
  );

/**
 * Turns a detected list into a site config. The fields are generalized over the cards the config itself finds,
 * which may differ from the detected ones.
 */
export function entryFromDetection({ offers }: ListDetection, base: string): ProposedEntry | null {
  const doc = offers[0]?.card.ownerDocument;
  const link = offerLinkSelector(
    offers.map((offer) => offer.card),
    offers.flatMap((offer) => offerLinks(offer, base)),
    base,
  );
  if (!doc || !link) return null;
  const cards = cardsAroundLinks(queryAll(doc, link), doc.body, base);
  const title = fieldSelector(
    cards,
    offers.map((offer) => offer.title),
  );
  if (!title) return null;
  const companies = offers.flatMap((offer) => (offer.company ? [offer.company] : []));
  const company = fieldSelector(cards, companies);
  return { card: `${CLOSEST_PREFIX}${link}`, link, title, ...(company && { company }) };
}

function linksNear(title: Element): Element[] {
  const own = title.closest('a[href]');
  if (own) return [own];
  for (let node = title.parentElement; node && node !== title.ownerDocument.body; node = node.parentElement) {
    const links = queryAll(node, 'a[href]');
    if (links.length > 0) return links;
  }
  return [];
}

interface AroundTitles {
  card: string;
  link?: string;
  cards: Element[];
}

const holdsTitles = (cards: Element[], titles: Element[]) =>
  titles.every((title) => cards.some((card) => card.contains(title)));

const inDocumentOrder = (elements: Element[]) =>
  [...elements].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

export function listAroundTitles(titles: Element[], base: string): AroundTitles | null {
  return listAroundLinks(titles, base) ?? listByRepeats(titles, base);
}

/**
 * A title's offer link shares a URL pattern with the links of other offers; of several links near it, the one whose
 * pattern links the most offers. Pagination and other links of that pattern outside the list make cards with much
 * less text than the picked ones: those are left out.
 */
function listAroundLinks(titles: Element[], base: string): AroundTitles | null {
  const doc = titles[0]?.ownerDocument;
  if (!doc) return null;
  const groups = groupLinks(doc, base);
  const picked = titles.flatMap((title) => {
    const near = linksNear(title);
    const best = groups
      .filter((group) => group.links.some((link) => near.includes(link)))
      .sort((a, b) => b.offers.size - a.offers.size)[0];
    return best ? [best] : [];
  });
  const links = inDocumentOrder([...new Set(picked.flatMap((group) => group.links))]);
  const around = cardsAroundLinks(links, doc.body, base);
  const pickedCards = around.filter((card) => titles.some((title) => card.contains(title)));
  const least = Math.min(...pickedCards.map((card) => textElements(card).length));
  const listed = around.filter((card) => textElements(card).length * 2 >= least);
  const link = offerLinkSelector(
    listed,
    links.filter((l) => listed.some((card) => card.contains(l))),
    base,
  );
  if (!link) return null;
  const cards = cardsAroundLinks(queryAll(doc, link), doc.body, base);
  return holdsTitles(cards, titles) ? { card: `${CLOSEST_PREFIX}${link}`, link, cards } : null;
}

function listByRepeats(titles: Element[], base: string): AroundTitles | null {
  const repeats = [...new Map(titles.flatMap(repeatedCards).map((repeat) => [repeat.card, repeat])).values()];
  const card = cardSelector(repeats);
  if (!card) return null;
  const cards = findCards(titles[0]!.ownerDocument, { card, title: '', company: '' }, base);
  return holdsTitles(cards, titles) ? { card, cards } : null;
}
