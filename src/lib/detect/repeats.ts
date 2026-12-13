import { cleanText } from '../matching/normalize';
import { MIN_OFFERS } from './list';

export interface RepeatedCard {
  card: Element;
  title: Element;
}

interface Step {
  tag: string;
  index: number;
}

const sameTag = (el: Element, tag: string) => [...el.children].filter((child) => child.localName === tag);

function pathTo(ancestor: Element, el: Element): Step[] {
  const steps: Step[] = [];
  for (let node = el; node !== ancestor; node = node.parentElement!) {
    steps.unshift({ tag: node.localName, index: sameTag(node.parentElement!, node.localName).indexOf(node) });
  }
  return steps;
}

function titleAt(card: Element, path: Step[]): Element | undefined {
  let found: Element | undefined = card;
  for (const { tag, index } of path) found = found && sameTag(found, tag)[index];
  return found && cleanText(found.textContent) ? found : undefined;
}

export function repeatedCards(title: Element): RepeatedCard[] {
  let best: RepeatedCard[] = [];
  const body = title.ownerDocument.body;
  for (let card = title; card.parentElement && card.parentElement !== body; card = card.parentElement) {
    const path = pathTo(card, title);
    const siblings = [...card.parentElement.children].filter((sibling) => sibling.localName === card.localName);
    const repeats = siblings.flatMap((sibling) => {
      const found = titleAt(sibling, path);
      return found ? [{ card: sibling, title: found }] : [];
    });
    if (repeats.length >= best.length && repeats.some((repeat) => repeat.card === card)) best = repeats;
  }
  return best.length >= MIN_OFFERS ? best : [];
}
