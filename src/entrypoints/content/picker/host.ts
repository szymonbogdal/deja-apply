import baseCss from '@/assets/style.css?inline';
import { UI_ATTR } from '@/lib/extract/dom';
import { el } from '../elements';
import { CARD_CSS, DISPLAY_VAR, dock } from '../own-ui';

const LAYER_CSS = `
.layer { position: fixed; inset: 0; overflow: hidden; pointer-events: none; }
.hl { position: absolute; top: 0; left: 0; border-radius: 3px; pointer-events: none; }
.hl.card { outline: 2px dashed #2563eb; outline-offset: -2px; }
.hl.title { background: rgba(22, 163, 74, .2); outline: 2px solid #16a34a; }
.hl.company { background: rgba(147, 51, 234, .18); outline: 2px solid #9333ea; }
.hl.applied { background: rgba(217, 119, 6, .22); outline: 2px solid #d97706; }
/* Apply buttons are often blue and have their own border: a ring outside it, in colours no button uses together. */
.hl.apply { outline: 3px solid #facc15; outline-offset: 3px; box-shadow: 0 0 0 9px #111827; border-radius: 6px; }
.hl.hover { background: rgba(225, 29, 72, .1); outline: 2px solid #e11d48; }
`;

const PANEL_CSS = `
.card { width: 350px; max-height: calc(100vh - 32px); overflow: auto; }
p { margin: 8px 0; }
p.scope { margin: 0 0 6px; }
.legend { display: flex; flex-wrap: wrap; gap: 6px; font-size: 11.5px; }
.chip { padding: 0 6px; border: 2px solid; border-radius: 4px; }
.chip-card { border-style: dashed; border-color: #2563eb; }
.chip-title { border-color: #16a34a; background: rgba(22, 163, 74, .2); }
.chip-company { border-color: #9333ea; background: rgba(147, 51, 234, .18); }
.chip-applied { border-color: #d97706; background: rgba(217, 119, 6, .22); }
.chip-apply { border-color: #facc15; box-shadow: 0 0 0 2px #111827; }
.offers { margin: 8px 0; padding: 0; overflow: hidden; border: 1px solid var(--line); border-radius: var(--radius-sm); list-style: none; font-size: 12px; }
.offers li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 120px); gap: 8px; padding: 4px 8px; border-top: 1px solid var(--line); }
.offers li:first-child { border-top: 0; }
.offers li.head { background: var(--surface-2); color: var(--muted); font-weight: 600; }
.offers span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.offers .missing { color: var(--muted); font-style: italic; }
.offers .more { display: block; color: var(--muted); }
.choice { margin: 8px 0; padding: 0; border: 0; }
.choice legend { padding: 0; }
.choice label { display: flex; gap: 6px; align-items: baseline; margin-top: 4px; cursor: pointer; }
.choice input { margin: 0; accent-color: var(--accent); }
.row { margin-top: 10px; }
.row .push { margin-left: auto; }
.hint { margin-bottom: 0; }
`;

const HIDE_ATTR = 'data-deja-apply-hide-ui';

// Marks and the pill would cover the outlines, and a click on them is not a pick: it would save the offer.
const PAGE_CSS = `html[${HIDE_ATTR}] { ${DISPLAY_VAR}: none !important; }`;

export interface PickerHost {
  layer: HTMLElement;
  panel: HTMLElement;
  hideOwnUi: (hidden: boolean) => void;
  moveLeft: (left: boolean) => void;
  remove: () => void;
}

export function createPickerHost(): PickerHost {
  const host = document.createElement('div');
  host.setAttribute(UI_ATTR, '');
  host.style.cssText =
    'all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483646 !important; pointer-events: none !important; display: block !important;';
  const layer = el('div', 'layer');
  host.attachShadow({ mode: 'open' }).append(el('style', '', LAYER_CSS), layer);
  const pageStyle = document.createElement('style');
  pageStyle.setAttribute(UI_ATTR, '');
  pageStyle.textContent = PAGE_CSS;
  document.documentElement.append(pageStyle, host);
  const panel = el('section', 'card');
  dock.slot('picker').replaceChildren(el('style', '', baseCss + CARD_CSS + PANEL_CSS), el('div', 'ui', panel));
  return {
    layer,
    panel,
    hideOwnUi: (hidden) => document.documentElement.toggleAttribute(HIDE_ATTR, hidden),
    moveLeft: (left) => dock.setLeft(left),
    remove: () => {
      document.documentElement.removeAttribute(HIDE_ATTR);
      dock.setLeft(false);
      dock.remove('picker');
      pageStyle.remove();
      host.remove();
    },
  };
}
