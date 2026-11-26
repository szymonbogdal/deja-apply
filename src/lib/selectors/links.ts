import { cardsAroundLinks } from '../extract/cards';
import { queryAll } from '../extract/dom';
import { generatedClasses } from './generated';
import { searchSelector, type Evaluation } from './search';
import { elementCandidates } from './steps';

/**
 * The link selector of a "closest:" card. A config climbs from each matched link to its card, and reads the offer URL
 * from the first matched link in the card, so the selector has to give back the detected cards with that URL right.
 */
export function offerLinkSelector(cards: Element[], offerLinks: Element[], base: string): string | null {
  const doc = cards[0]?.ownerDocument;
  const cardOf = (link: Element) => cards.find((card) => card.contains(link));
  const links = offerLinks.filter(cardOf);
  if (!doc || !links[0]) return null;
  const isGenerated = generatedClasses(doc);
  const targets = new Set(cards);
  const isOfferLink = new Set(links);

  const evaluate = (selector: string): Evaluation<Element> => {
    const matched = queryAll(doc, selector);
    const found = cardsAroundLinks(matched, doc.body, base);
    const readsOfferUrl = (card: Element) => isOfferLink.has(matched.find((link) => card.contains(link))!);
    const covered = new Set(found.filter((card) => targets.has(card) && readsOfferUrl(card)));
    const uncovered = links.filter((link) => !covered.has(cardOf(link)!));
    const extra = found.filter((card) => !targets.has(card)).length;
    return {
      score: [covered.size - extra, covered.size],
      perfect: covered.size === cards.length && extra === 0,
      uncovered,
    };
  };
  return searchSelector(links[0], (link) => elementCandidates(link, cardOf(link)!, isGenerated), evaluate);
}
