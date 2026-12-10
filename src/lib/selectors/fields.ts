import { OWN_TEXT_PREFIX } from '../config/portals';
import { withoutLeadingDate } from '../dates';
import { appliedPhraseLength } from '../detect/vocabulary';
import { saysMarkerWord } from '../extract/cards';
import { elementLabel, elementText, ownText, queryAll } from '../extract/dom';
import { generatedClasses } from './generated';
import { searchSelector, type Evaluation } from './search';
import { byStability, elementCandidates, type Candidate } from './steps';

function cardIndex(cards: Element[]): Map<Element, number> {
  const index = new Map<Element, number>();
  cards.forEach((card, i) => {
    index.set(card, i);
    for (const el of card.querySelectorAll('*')) index.set(el, i);
  });
  return index;
}

const sameText = (a: Element, b: Element) => elementText(a) === elementText(b);

type Verdict = 'read' | 'wrong' | 'missed' | 'guessed' | 'empty';

/**
 * A config reads the text of the first match in a card. A picked value must be read as it is, even from a wrapper
 * of the picked element; without a pick, matches with different texts would make the config guess.
 */
function verdict(texts: string[], pick: Element | undefined): Verdict {
  const [first, ...rest] = texts;
  if (pick) {
    if (first === undefined) return 'missed';
    return first === elementText(pick) ? 'read' : 'wrong';
  }
  if (first === undefined) return 'empty';
  return rest.every((text) => text === first) ? 'read' : 'guessed';
}

const excludedBy = (excluded: Element[]) => (el: Element) =>
  excluded.some((other) => other === el || ((other.contains(el) || el.contains(other)) && sameText(el, other)));

/** Scores a selector by what a config with it would read from each card, or rules it out. */
function fieldReader(cards: Element[], picked: Element[], excluded: Element[]) {
  const doc = cards[0]!.ownerDocument;
  const index = cardIndex(cards);
  const picks = new Map(picked.flatMap((el) => (index.has(el) ? [[index.get(el)!, el] as const] : [])));
  const isExcluded = excludedBy(excluded);

  return (selector: string): Evaluation<Element> | null => {
    const texts = cards.map(() => [] as string[]);
    for (const el of queryAll(doc, selector)) {
      if (isExcluded(el)) return null;
      const i = index.get(el);
      if (i !== undefined) texts[i]!.push(elementText(el));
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

function candidatesIn(cards: Element[]) {
  const isGenerated = generatedClasses(cards[0]!.ownerDocument);
  return (el: Element) => {
    const card = cards.find((card) => card.contains(el))!;
    return sameValue(el, card).flatMap((node) => elementCandidates(node, card, isGenerated));
  };
}

/**
 * A selector relative to the card that reads the picked elements and generalizes to the other cards, finding
 * exactly one element in as many of them as it can. It never matches an excluded element.
 */
export function fieldSelector(cards: Element[], picked: Element[], excluded: Element[] = []): string | null {
  const first = picked.find((el) => cards.some((card) => card.contains(el)));
  if (!first) return null;
  return searchSelector(first, candidatesIn(cards), fieldReader(cards, picked, excluded));
}

function markerWord(el: Element): string | undefined {
  return /\p{L}{3,}/u.exec(elementLabel(el).toLowerCase())?.[0];
}

export interface MarkerSelector {
  selector: string;
  words?: string[];
}

function markerPhrase(el: Element): string | null {
  const label = elementLabel(el);
  const length = appliedPhraseLength(label);
  return length
    ? withoutLeadingDate(label)
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .slice(0, length)
        .join(' ')
    : null;
}

export function markerSelector(cards: Element[], picked: Element[], excluded: Element[] = []): MarkerSelector | null {
  const first = picked.find((el) => cards.some((card) => card.contains(el)));
  const word = first && markerWord(first);
  if (!first || !word) return null;
  const doc = first.ownerDocument;
  const index = cardIndex(cards);
  const isExcluded = excludedBy(excluded);

  const evaluate = (selector: string): Evaluation<Element> | null => {
    const matches = queryAll(doc, selector).filter((el) => index.has(el));
    if (matches.some((el) => isExcluded(el) || markerWord(el) !== word)) return null;
    const marked = new Set(matches.map((el) => index.get(el)));
    const uncovered = picked.filter((el) => !marked.has(index.get(el)));
    return { score: [picked.length - uncovered.length, marked.size], perfect: uncovered.length === 0, uncovered };
  };
  const selector = searchSelector(first, candidatesIn(cards), evaluate);
  if (selector) return { selector };

  const phrase = markerPhrase(first);
  if (!phrase) return null;
  const words = [phrase];
  const evaluateWithWords = (selector: string): Evaluation<Element> | null => {
    const found = queryAll(doc, selector).filter((el) => index.has(el));
    const matches = found.filter((el) => saysMarkerWord(el, words));
    if (matches.some(isExcluded)) return null;
    const marked = new Set(matches.map((el) => index.get(el)));
    const uncovered = picked.filter((el) => !marked.has(index.get(el)));
    // Fewer other texts in the same place keep the selector to the marker, away from titles like "Applied AI".
    return {
      score: [picked.length - uncovered.length, marked.size, matches.length - found.length],
      perfect: false,
      uncovered,
    };
  };
  const withWords = searchSelector(first, candidatesIn(cards), evaluateWithWords);
  return withWords ? { selector: withWords, words } : null;
}

function visibleFieldSelector(
  picked: Element,
  read: (el: Element) => string,
  nodes: (el: Element) => Element[],
): string | null {
  const doc = picked.ownerDocument;
  const text = read(picked);
  if (!text || !doc.body.contains(picked)) return null;
  const isGenerated = generatedClasses(doc);
  const candidatesFor = (el: Element) => nodes(el).flatMap((node) => elementCandidates(node, doc.body, isGenerated));

  const evaluate = (selector: string): Evaluation<Element> | null => {
    const visible = queryAll(doc, selector).filter((el) => el.checkVisibility());
    if (!visible[0] || read(visible[0]) !== text) return null;
    return { score: [-visible.length], perfect: visible.length === 1, uncovered: [] };
  };
  return searchSelector(picked, candidatesFor, evaluate);
}

export const pageFieldSelector = (picked: Element) =>
  visibleFieldSelector(picked, elementText, (el) => sameValue(el, el.ownerDocument.body));

/** Reads the picked element without the label inside it: "Acme" from "<span>Company: </span>Acme". */
export function ownTextSelector(picked: Element): string | null {
  const selector = visibleFieldSelector(picked, ownText, (el) => [el]);
  return selector && `${OWN_TEXT_PREFIX}${selector}`;
}

const MAX_BASES = 5;
const MAX_EXCLUSIONS = 30;

const stableFirst = (candidates: Candidate[]) =>
  [...new Map(candidates.map((candidate) => [candidate.selector, candidate])).values()].sort(byStability);

export function pageButtonSelector(picked: Element): string | null {
  const doc = picked.ownerDocument;
  const label = elementLabel(picked);
  if (!label || !doc.body.contains(picked)) return null;
  const isGenerated = generatedClasses(doc);
  const candidatesFor = (el: Element) => elementCandidates(el, doc.body, isGenerated);
  const visible = (selector: string) => queryAll(doc, selector).filter((el) => el.checkVisibility());
  const isOther = (el: Element) => elementLabel(el) !== label;
  const copies = visible(picked.localName).filter((el) => !isOther(el)).length;

  const evaluate = (selector: string): Evaluation<Element> | null => {
    const matches = visible(selector);
    if (!matches.includes(picked) || matches.some(isOther)) return null;
    return { score: [matches.length], perfect: matches.length >= copies, uncovered: [] };
  };
  const found = searchSelector(picked, candidatesFor, evaluate);
  if (found && evaluate(found)!.perfect) return found;

  // Buttons styled alike, such as "Search" and "Apply", share every selector: the others are left out with :not().
  const bases = stableFirst(candidatesFor(picked)).filter((base) => {
    const matches = visible(base.selector);
    return matches.includes(picked) && matches.filter((el) => !isOther(el)).length >= copies;
  });
  for (const base of bases.slice(0, MAX_BASES)) {
    const other = visible(base.selector).find(isOther)!;
    for (const exclusion of stableFirst(candidatesFor(other)).slice(0, MAX_EXCLUSIONS)) {
      const selector = `${base.selector}:not(${exclusion.selector})`;
      if (evaluate(selector)?.perfect) return selector;
    }
  }
  return found;
}
