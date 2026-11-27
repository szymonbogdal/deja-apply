import type { ListSelectors } from '../config/portals';
import { fieldElement } from '../extract/cards';
import { elementText, UI_ATTR } from '../extract/dom';
import { markerSelector } from '../selectors/fields';
import { isAppliedLabel } from './vocabulary';

const label = (el: Element) => elementText(el) || el.getAttribute('aria-label') || el.getAttribute('title') || '';

function markerIn(card: Element, fields: Element[]): Element | null {
  const outsideFields = (el: Element) => !fields.some((field) => field.contains(el) || el.contains(field));
  const found = [...card.querySelectorAll('*')].filter(
    (el) => !el.closest(`[${UI_ATTR}]`) && outsideFields(el) && isAppliedLabel(label(el)),
  );
  return found.find((el) => !found.some((other) => other !== el && el.contains(other))) ?? null;
}

export function proposeAppliedMarker(cards: Element[], entry: ListSelectors): string | null {
  const markers = cards
    .map((card) => {
      const fields = [fieldElement(card, entry.title), fieldElement(card, entry.company)].filter((el) => el !== null);
      return markerIn(card, fields);
    })
    .filter((el) => el !== null);
  if (markers.length === 0 || (cards.length > 1 && markers.length === cards.length)) return null;
  return markerSelector(cards, markers);
}
