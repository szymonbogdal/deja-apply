import { UI_ATTR } from '../extract/dom';

const SKIPPED = `script, style, noscript, template, svg, select, [${UI_ATTR}], [hidden], [aria-hidden="true"]`;
const SCREEN_READER_ONLY = /(^|[-_])(sr-only|visually-hidden|screen-reader)/;

const hasOwnText = (el: Element) =>
  [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== '');

const isSkipped = (el: Element, card: Element) => {
  for (let node: Element | null = el; node && node !== card.parentElement; node = node.parentElement) {
    if (node.matches(SKIPPED) || SCREEN_READER_ONLY.test(node.getAttribute('class') ?? '')) return true;
  }
  return false;
};

export function textElements(card: Element): Element[] {
  return [card, ...card.querySelectorAll('*')].filter((el) => hasOwnText(el) && !isSkipped(el, card));
}

const TEXT_WRAPPERS = new Set([
  'a',
  'b',
  'em',
  'i',
  'small',
  'span',
  'strong',
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
]);

/**
 * The outermost text-level wrapper of the same text, so that "<p>Acme</p>" and "<p><a>Acme</a></p>" end up in one
 * place. Blocks are not climbed: whether a block holds only this text depends on which other fields the card has.
 */
function outermostWithSameText(el: Element, card: Element): Element {
  const text = el.textContent!.trim();
  let top = el;
  for (let parent = top.parentElement; top !== card && parent; parent = top.parentElement) {
    if (!TEXT_WRAPPERS.has(parent.localName) || parent.textContent!.trim() !== text) break;
    top = parent;
  }
  return top;
}

export function fieldElements(card: Element): Element[] {
  return [...new Set(textElements(card).map((el) => outermostWithSameText(el, card)))];
}
