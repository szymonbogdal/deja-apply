import type { HighlightKind } from './highlights';

export interface PanelAction {
  label: string;
  run: () => void;
  primary?: boolean;
  disabled?: boolean;
}

export interface PanelView {
  title: string;
  text?: string;
  notes?: { text: string; tone: 'ok' | 'warn' | 'err' }[];
  legend?: HighlightKind[];
  offers?: { title: string; company: string }[];
  actions: PanelAction[];
  links?: PanelAction[];
  hint?: string;
}

const LEGEND: Partial<Record<HighlightKind, string>> = {
  card: 'Offer',
  title: 'Title',
  company: 'Company',
  applied: '“Applied” marker',
};

const PREVIEW = 5;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function button({ label, run, primary, disabled }: PanelAction, className = ''): HTMLButtonElement {
  const node = el('button', [className, primary ? 'primary' : ''].join(' ').trim(), label);
  node.type = 'button';
  node.disabled = !!disabled;
  node.addEventListener('click', run);
  return node;
}

function preview(offers: { title: string; company: string }[]): HTMLElement {
  const list = el('ol', 'offers');
  for (const offer of offers.slice(0, PREVIEW)) {
    list.append(el('li', '', el('span', 'offer-title', offer.title || '—'), el('span', 'muted', offer.company || '—')));
  }
  if (offers.length > PREVIEW) list.append(el('li', 'muted more', `and ${offers.length - PREVIEW} more`));
  return list;
}

export function renderPanel(root: HTMLElement, view: PanelView, onClose: () => void, onMove: () => void): void {
  const move = button({ label: '⇆', run: onMove }, 'icon');
  move.title = 'Move to the other side';
  const close = button({ label: '×', run: onClose }, 'icon');
  close.title = 'Close (Esc)';
  const body: Node[] = [el('header', '', el('h2', '', view.title), move, close)];
  if (view.text) body.push(el('p', '', view.text));
  for (const note of view.notes ?? []) body.push(el('p', `small ${note.tone}`, note.text));
  if (view.legend?.length) {
    body.push(el('p', 'legend small', ...view.legend.map((kind) => el('span', `chip ${kind}`, LEGEND[kind] ?? kind))));
  }
  if (view.offers) body.push(preview(view.offers));
  body.push(el('div', 'row', ...view.actions.map((action) => button(action))));
  if (view.links?.length) body.push(el('div', 'row small', ...view.links.map((link) => button(link, 'link'))));
  if (view.hint) body.push(el('p', 'small muted', view.hint));
  root.replaceChildren(...body);
}
