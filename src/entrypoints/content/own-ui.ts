import { UI_ATTR } from '@/lib/extract/dom';

/** Marks and the pill resist page styles with an inline `all: initial !important`; only this variable can hide them. */
export const DISPLAY_VAR = '--deja-apply-display';

export const HOST_DISPLAY = `display: var(${DISPLAY_VAR}, block) !important;`;

const CORNER_ATTR = 'data-deja-apply-corner';

/** Notices stack in the top right corner instead of covering each other. */
export function cornerHost(attr: string): HTMLElement {
  let corner = document.querySelector<HTMLElement>(`[${CORNER_ATTR}]`);
  if (!corner) {
    corner = document.createElement('div');
    corner.setAttribute(UI_ATTR, '');
    corner.setAttribute(CORNER_ATTR, '');
    corner.style.cssText = `all: initial !important; position: fixed !important; z-index: 2147483646 !important; right: 16px !important; top: 16px !important; display: var(${DISPLAY_VAR}, flex) !important; flex-direction: column !important; align-items: flex-end !important; gap: 8px !important;`;
    document.documentElement.append(corner);
  }
  const host = document.createElement('div');
  host.setAttribute(UI_ATTR, '');
  host.setAttribute(attr, '');
  host.style.cssText = 'all: initial !important; display: block !important;';
  host.attachShadow({ mode: 'open' });
  corner.append(host);
  return host;
}
