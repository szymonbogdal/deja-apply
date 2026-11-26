import { CLOSEST_PREFIX, type ListSelectors } from '../config/portals';
import { cardsAroundLinks } from '../extract/cards';
import { queryAll } from '../extract/dom';
import { cleanUrl } from '../matching/url';
import { fieldSelector } from '../selectors/fields';
import { offerLinkSelector } from '../selectors/links';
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
