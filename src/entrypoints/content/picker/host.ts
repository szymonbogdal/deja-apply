import baseCss from '@/assets/style.css?inline';
import { UI_ATTR } from '@/lib/extract/dom';
import { DISPLAY_VAR } from '../own-ui';

const CSS = `
.layer { position: fixed; inset: 0; overflow: hidden; pointer-events: none; }
.hl { position: absolute; top: 0; left: 0; border-radius: 3px; pointer-events: none; }
.hl.card { outline: 2px dashed #2563eb; outline-offset: -2px; }
.hl.title { background: rgba(22, 163, 74, .2); outline: 2px solid #16a34a; }
.hl.company { background: rgba(147, 51, 234, .18); outline: 2px solid #9333ea; }
.hl.applied { background: rgba(217, 119, 6, .22); outline: 2px solid #d97706; }
/* Apply buttons are often blue and have their own border: a ring outside it, in colours no button uses together. */
.hl.apply { outline: 3px solid #facc15; outline-offset: 3px; box-shadow: 0 0 0 9px #111827; border-radius: 6px; }
.hl.hover { background: rgba(225, 29, 72, .1); outline: 2px solid #e11d48; }
.panel { position: fixed; top: 16px; right: 16px; width: 340px; max-height: calc(100vh - 32px); overflow: auto;
  padding: 10px 14px 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg); color: var(--fg);
  box-shadow: 0 8px 30px rgba(0, 0, 0, .25); pointer-events: auto;
  font: 13px/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; text-align: left; }
.panel.left { right: auto; left: 16px; }
header { display: flex; align-items: center; gap: 2px; }
h2 { flex: 1; margin: 0; font-size: 15px; }
p { margin: 8px 0; }
p.scope { margin: 0 0 2px; }
button.icon { padding: 0 6px; border: 0; background: none; color: var(--muted); font-size: 16px; line-height: 1.4; }
button.icon:hover { color: var(--fg); }
.row { margin-top: 10px; }
.legend { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { padding: 0 6px; border-radius: 4px; border: 2px solid; }
.chip.card { border-style: dashed; border-color: #2563eb; }
.chip.title { border-color: #16a34a; background: rgba(22, 163, 74, .2); }
.chip.company { border-color: #9333ea; background: rgba(147, 51, 234, .18); }
.chip.applied { border-color: #d97706; background: rgba(217, 119, 6, .22); }
.chip.apply { border-color: #facc15; box-shadow: 0 0 0 2px #111827; }
.offers { margin: 8px 0; padding-left: 20px; }
.offers li { margin: 3px 0; }
.offers span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.offer-title { font-weight: 600; }
.offers .more { list-style: none; }
`;

const HIDE_ATTR = 'data-deja-apply-hide-ui';

// Marks and the pill would cover the outlines, and a click on them is not a pick: it would save the offer.
const PAGE_CSS = `html[${HIDE_ATTR}] { ${DISPLAY_VAR}: none !important; }`;

export interface PickerHost {
  layer: HTMLElement;
  panel: HTMLElement;
  hideOwnUi: (hidden: boolean) => void;
  remove: () => void;
}

export function createPickerHost(): PickerHost {
  const host = document.createElement('div');
  host.setAttribute(UI_ATTR, '');
  host.style.cssText =
    'all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483647 !important; pointer-events: none !important; display: block !important;';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = baseCss + CSS;
  const layer = document.createElement('div');
  layer.className = 'layer';
  const panel = document.createElement('section');
  panel.className = 'panel';
  shadow.append(style, layer, panel);
  const pageStyle = document.createElement('style');
  pageStyle.setAttribute(UI_ATTR, '');
  pageStyle.textContent = PAGE_CSS;
  document.documentElement.append(pageStyle, host);
  return {
    layer,
    panel,
    hideOwnUi: (hidden) => document.documentElement.toggleAttribute(HIDE_ATTR, hidden),
    remove: () => {
      document.documentElement.removeAttribute(HIDE_ATTR);
      pageStyle.remove();
      host.remove();
    },
  };
}
