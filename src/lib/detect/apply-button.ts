import { elementLabel, queryAll } from '../extract/dom';
import { pageButtonSelector } from '../selectors/fields';
import { isApplyLabel } from './vocabulary';

const CLICKABLE = 'a[href], button, [role="button"], input[type="submit"], input[type="button"]';

function findApplyButton(doc: Document): Element | null {
  return queryAll(doc, CLICKABLE).find((el) => el.checkVisibility() && isApplyLabel(elementLabel(el))) ?? null;
}

export function proposeApplyButton(doc: Document): string | null {
  const button = findApplyButton(doc);
  return button && pageButtonSelector(button);
}

export const clickedButton = (el: Element) => el.closest(CLICKABLE) ?? el;
