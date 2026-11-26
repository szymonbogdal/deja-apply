import { cleanText, queryAll } from '../extract/dom';
import { generatedClasses } from './generated';
import { searchSelector, type Evaluation } from './search';
import { elementCandidates } from './steps';

function cardIndex(cards: Element[]): Map<Element, number> {
  const index = new Map<Element, number>();
  cards.forEach((card, i) => {
    index.set(card, i);
    for (const el of card.querySelectorAll('*')) index.set(el, i);
  });
  return index;
}

const textOf = (el: Element) => cleanText(el.textContent);
const sameText = (a: Element, b: Element) => textOf(a) === textOf(b);

type Verdict = 'read' | 'wrong' | 'missed' | 'guessed' | 'empty';

/**
 * A config reads the text of the first match in a card. A picked value must be read as it is, even from a wrapper
 * of the picked element; without a pick, matches with different texts would make the config guess.
 */
function verdict(texts: string[], pick: Element | undefined): Verdict {
  const [first, ...rest] = texts;
  if (pick) {
    if (first === undefined) return 'missed';
    return first === textOf(pick) ? 'read' : 'wrong';
  }
  if (first === undefined) return 'empty';
  return rest.every((text) => text === first) ? 'read' : 'guessed';
}

/** Scores a selector by what a config with it would read from each card, or rules it out. */
function fieldReader(cards: Element[], picked: Element[], excluded: Element[]) {
  const doc = cards[0]!.ownerDocument;
  const index = cardIndex(cards);
  const picks = new Map(picked.flatMap((el) => (index.has(el) ? [[index.get(el)!, el] as const] : [])));
  const isExcluded = (el: Element) =>
    excluded.some((other) => other === el || ((other.contains(el) || el.contains(other)) && sameText(el, other)));

  return (selector: string): Evaluation<Element> | null => {
    const texts = cards.map(() => [] as string[]);
    for (const el of queryAll(doc, selector)) {
      if (isExcluded(el)) return null;
      const i = index.get(el);
      if (i !== undefined) texts[i]!.push(textOf(el));
    }
    const verdicts = texts.map((cardTexts, i) => verdict(cardTexts, picks.get(i)));
    if (verdicts.includes('wrong')) return null;

    const count = (wanted: Verdict) => verdicts.filter((v) => v === wanted).length;
    const single = texts.filter((cardTexts) => cardTexts.length > 0 && new Set(cardTexts).size === 1).length;
    return {
      score: [count('read') - count('guessed'), single],
      perfect: single === cards.length,
      uncovered: verdicts.flatMap((v, i) => (v === 'missed' ? [picks.get(i)!] : [])),
    };
  };
}

/** The picked element and the wrappers around it or inside it that hold the same text, like "<h2><a>…</a></h2>". */
function sameValue(el: Element, card: Element): Element[] {
  const chain = [el];
  let node = el;
  while (node !== card && node.parentElement && sameText(node.parentElement, el))
    chain.push((node = node.parentElement));
  node = el;
  while (node.children.length === 1 && sameText(node.children[0]!, el)) chain.push((node = node.children[0]!));
  return chain;
}

/**
 * A selector relative to the card that reads the picked elements and generalizes to the other cards, finding
 * exactly one element in as many of them as it can. It never matches an excluded element.
 */
export function fieldSelector(cards: Element[], picked: Element[], excluded: Element[] = []): string | null {
  const cardOf = (el: Element) => cards.find((card) => card.contains(el));
  const first = picked.find(cardOf);
  if (!first) return null;
  const isGenerated = generatedClasses(cards[0]!.ownerDocument);
  const candidatesFor = (el: Element) => {
    const card = cardOf(el)!;
    return sameValue(el, card).flatMap((node) => elementCandidates(node, card, isGenerated));
  };
  return searchSelector(first, candidatesFor, fieldReader(cards, picked, excluded));
}
