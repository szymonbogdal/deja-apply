import baseCss from '@/assets/style.css?inline';
import { UI_ATTR } from '@/lib/extract/dom';
import { HOST_DISPLAY } from '../own-ui';

const NOTICE_ATTR = 'data-deja-apply-notice';

const CSS = `
.notice { width: 300px; padding: 10px 12px 12px; border: 1px solid var(--border); border-left: 4px solid #ea580c;
  border-radius: 10px; background: var(--bg); color: var(--fg); box-shadow: 0 6px 24px rgba(0, 0, 0, .22);
  font: 13px/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; text-align: left; }
header { display: flex; align-items: center; gap: 6px; }
h2 { flex: 1; margin: 0; font-size: 14px; }
p { margin: 6px 0 10px; }
button.icon { padding: 0 6px; border: 0; background: none; color: var(--muted); font-size: 16px; line-height: 1.4; }
button.icon:hover { color: var(--fg); }
`;

export interface NoticeActions {
  onCheck: () => void;
  onClose: () => void;
}

function button(label: string, className: string, run: () => void): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.textContent = label;
  node.addEventListener('click', run);
  return node;
}

export function renderMarkerNotice({ onCheck, onClose }: NoticeActions): void {
  if (document.querySelector(`[${NOTICE_ATTR}]`)) return;
  const host = document.createElement('div');
  host.setAttribute(UI_ATTR, '');
  host.setAttribute(NOTICE_ATTR, '');
  host.style.cssText = `all: initial !important; position: fixed !important; z-index: 2147483646 !important; right: 16px !important; top: 16px !important; ${HOST_DISPLAY}`;
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = baseCss + CSS;
  const close = button('×', 'icon', onClose);
  close.title = 'Hide until the page reloads';
  const title = document.createElement('h2');
  title.textContent = 'DejaApply: “Applied” marker found';
  const header = document.createElement('header');
  header.append(title, close);
  const text = document.createElement('p');
  text.textContent =
    'This site seems to mark the offers you have applied to. Check the marker, and DejaApply saves those applications too.';
  const notice = document.createElement('section');
  notice.className = 'notice';
  notice.append(header, text, button('Check', 'primary', onCheck));
  shadow.append(style, notice);
  document.documentElement.append(host);
}

export function removeMarkerNotice(): void {
  document.querySelector(`[${NOTICE_ATTR}]`)?.remove();
}
