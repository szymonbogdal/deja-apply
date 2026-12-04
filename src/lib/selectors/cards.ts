import type { RepeatedCard } from '../detect/repeats';
import { textElements } from '../detect/text';
import { outermost } from '../extract/cards';
import { queryAll } from '../extract/dom';
import { generatedClasses } from './generated';
import { searchSelector, type Evaluation } from './search';
import { elementCandidates, prefixSteps } from './steps';

function chain(card: Element, title: Element): Element[] {
  const nodes: Element[] = [];
  for (let node = title.parentElement; node && card.contains(node); node = node.parentElement) nodes.push(node);
  return nodes;
}

export function cardSelector(repeats: RepeatedCard[]): string | null {
  const first = repeats[0];
  if (!first) return null;
  const doc = first.card.ownerDocument;
  const isGenerated = generatedClasses(doc);
  const texts = repeats.map(({ card }) => textElements(card));
  const candidatesFor = ({ card, title }: RepeatedCard) =>
    chain(card, title).flatMap((node) => [...prefixSteps(node), ...elementCandidates(node, doc.body, isGenerated)]);

  const evaluate = (selector: string): Evaluation<RepeatedCard> => {
    const matched = outermost(queryAll(doc, selector));
    const inCard = repeats.map(({ card }) => matched.filter((el) => card.contains(el)));
    const covered = repeats.filter(
      (_, i) => inCard[i]!.length === 1 && texts[i]!.every((el) => inCard[i]![0]!.contains(el)),
    );
    const extra = matched.length - covered.length;
    return {
      score: [covered.length - extra, covered.length],
      perfect: covered.length === repeats.length && extra === 0,
      uncovered: repeats.filter((repeat) => !covered.includes(repeat)),
    };
  };
  return searchSelector(first, candidatesFor, evaluate);
}
