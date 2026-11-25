export const UI_ATTR = 'data-deja-apply';

export const cleanText = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

const isOwnUi = (el: Element) => !!el.closest(`[${UI_ATTR}]`);

export function queryAll(root: ParentNode, selector: string): Element[] {
  return [...root.querySelectorAll(selector)].filter((el) => !isOwnUi(el));
}
