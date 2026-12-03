import { listSelectors, type PortalEntry } from '../config/portals';
import { findOfferList } from '../detect/list';
import { looksLikeOfferPage } from '../detect/offer-page';
import { findCards, readCard } from '../extract/cards';
import { extractPageOffer } from '../extract/offer';

export type ListCheck = 'read' | 'incomplete' | 'missed' | 'none';

const MIN_CARDS = 3;

export function checkListPage(doc: Document, entry: PortalEntry, base: string): ListCheck {
  const list = listSelectors(entry);
  if (!list) return 'none';
  if (extractPageOffer(doc, entry) || looksLikeOfferPage(doc, entry, base)) return 'none';
  const cards = findCards(doc, list, base).map((card) => readCard(card, list, base));
  const complete = cards.filter((card) => card.title && card.company).length;
  if (complete > 0 && complete * 2 >= cards.length) return 'read';
  if (cards.length >= MIN_CARDS) return 'incomplete';
  const detected = findOfferList(doc, base);
  return detected && detected.confidence !== 'low' && detected.cards.length >= MIN_CARDS ? 'missed' : 'none';
}
