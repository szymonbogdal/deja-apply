export const UI_ATTR = 'data-deja-apply';

export const cleanText = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

const CLIPPED_AWAY = /^rect\((\s*[01](px)?\s*,?){4}\)$/;
const UNRENDERED = new Set(['script', 'style', 'noscript', 'template', 'title', 'desc']);

function isClippedAway(style: CSSStyleDeclaration): boolean {
  if (style.position !== 'absolute' && style.position !== 'fixed') return false;
  return CLIPPED_AWAY.test(style.clip) || /^inset\((50|100)%\)$/.test(style.clipPath);
}

// The field itself may be a copy hidden at this screen size that still holds the value, so only what it hides
// inside is left out.
function visibleText(el: Element, isField = true): string {
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (style && (isClippedAway(style) || (!isField && style.display === 'none'))) return '';
  let text = '';
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) text += node.textContent;
    else if (node.nodeType === Node.ELEMENT_NODE && !UNRENDERED.has((node as Element).localName)) {
      text += visibleText(node as Element, false);
    }
  }
  return text;
}

export const elementText = (el: Element | null | undefined) =>
  cleanText(el?.localName === 'img' ? el.getAttribute('alt') : el && visibleText(el));

export const ownText = (el: Element) =>
  cleanText(
    [...el.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent)
      .join(''),
  );

export const elementLabel = (el: Element) =>
  elementText(el) || cleanText(el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('value'));

const isOwnUi = (el: Element) => !!el.closest(`[${UI_ATTR}]`);

export function queryAll(root: ParentNode, selector: string): Element[] {
  return [...root.querySelectorAll(selector)].filter((el) => !isOwnUi(el));
}
