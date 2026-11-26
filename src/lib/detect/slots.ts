import { fieldElements } from './text';

/** One place in the card layout, with the element it holds in each card (or a gap). */
export interface Slot {
  steps: string[];
  elements: (Element | undefined)[];
}

interface ClassUse {
  /** Classes found in a single card carry an offer id or a state like "active", not the role of an element. */
  shared: Set<string>;
  /** Classes used at most once in every card name one element, like "offer-title", unlike "text-sm". */
  naming: Set<string>;
}

function classUse(cards: Element[]): ClassUse {
  const cardsWith = new Map<string, number>();
  const repeated = new Set<string>();
  for (const card of cards) {
    const inCard = new Map<string, number>();
    for (const el of card.querySelectorAll('[class]')) {
      for (const name of el.classList) inCard.set(name, (inCard.get(name) ?? 0) + 1);
    }
    for (const [name, count] of inCard) {
      cardsWith.set(name, (cardsWith.get(name) ?? 0) + 1);
      if (count > 1) repeated.add(name);
    }
  }
  const shared = new Set([...cardsWith].filter(([, count]) => count > 1).map(([name]) => name));
  return { shared, naming: new Set([...shared].filter((name) => !repeated.has(name))) };
}

function stepsFrom(card: Element, el: Element, shared: Set<string>): string[] {
  const steps: string[] = [];
  for (let node: Element = el; node !== card; node = node.parentElement!) {
    const classes = [...node.classList].filter((name) => shared.has(name)).sort();
    steps.push([node.localName, ...classes].join('.'));
  }
  return steps.reverse();
}

const filled = (slot: Slot) => slot.elements.filter(Boolean).length;

const disjoint = (a: Slot, b: Slot) => a.elements.every((el, i) => !el || !b.elements[i]);

const tagsOf = (steps: string[]) => steps.map((step) => step.split('.')[0]).join('>');

function sameRole(a: Slot, b: Slot, naming: Set<string>): boolean {
  if (tagsOf(a.steps) === tagsOf(b.steps)) return true;
  const classesA = (a.steps.at(-1) ?? '').split('.').slice(1);
  const classesB = new Set((b.steps.at(-1) ?? '').split('.').slice(1));
  return classesA.some((name) => naming.has(name) && classesB.has(name));
}

function closeness(a: Slot, b: Slot): number {
  let same = 0;
  while (same < a.steps.length && a.steps.at(-1 - same) === b.steps.at(-1 - same)) same++;
  return same;
}

/**
 * Promoted and regular cards often wrap the same field differently. A smaller slot that never shares a card with
 * a larger one of the same shape is taken as that field in the other kind of card.
 */
function mergeVariants(slots: Slot[], naming: Set<string>): Slot[] {
  const merged: Slot[] = [];
  for (const slot of [...slots].sort((a, b) => filled(b) - filled(a))) {
    const target = merged
      .filter((other) => disjoint(other, slot) && sameRole(other, slot, naming))
      .sort((a, b) => closeness(b, slot) - closeness(a, slot))[0];
    if (!target) merged.push({ steps: slot.steps, elements: [...slot.elements] });
    else slot.elements.forEach((el, i) => el && (target.elements[i] = el));
  }
  return merged;
}

/** Groups the cards' text elements by their place in the card, so that one slot is one field of every card. */
export function buildSlots(cards: Element[]): Slot[] {
  const { shared, naming } = classUse(cards);
  const slots = new Map<string, Slot>();
  cards.forEach((card, index) => {
    const seen = new Map<string, number>();
    for (const el of fieldElements(card)) {
      const steps = stepsFrom(card, el, shared);
      const path = steps.join('>');
      const nth = seen.get(path) ?? 0;
      seen.set(path, nth + 1);
      const key = `${path}#${nth}`;
      const slot = slots.get(key) ?? { steps, elements: new Array<Element | undefined>(cards.length) };
      slot.elements[index] = el;
      slots.set(key, slot);
    }
  });
  return mergeVariants([...slots.values()], naming);
}
