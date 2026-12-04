export const UI_ATTR = 'data-deja-apply';

export const cleanText = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

export const elementText = (el: Element | null | undefined) =>
  cleanText(el?.localName === 'img' ? el.getAttribute('alt') : el?.textContent);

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
