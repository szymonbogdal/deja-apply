import { OWN_TEXT_PREFIX } from '../config/portals';
import { elementLabel, elementText, ownText, queryAll } from '../extract/dom';
import { sameValue } from './fields';
import { generatedClasses } from './generated';
import { searchSelector, type Evaluation } from './search';
import { byStability, elementCandidates, type Candidate } from './steps';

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
