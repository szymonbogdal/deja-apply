import { el, iconButton, logo } from '../elements';
import type { HighlightKind } from './highlights';

export interface PanelAction {
  label: string;
  run: () => void;
  primary?: boolean;
  disabled?: boolean;
}

export interface PanelView {
  scope?: string;
  title: string;
  text?: string;
  notes?: { text: string; tone: 'ok' | 'warn' | 'err' }[];
  legend?: HighlightKind[];
  offers?: { title: string; company: string }[];
  actions: PanelAction[];
  hint?: string;
}

const LEGEND: Partial<Record<HighlightKind, string>> = {
  card: 'Offer',
  title: 'Title',
  company: 'Company',
  applied: '“Applied” marker',
  apply: '“Apply” button',
};

const PREVIEW = 5;

function button({ label, run, primary, disabled }: PanelAction, last: boolean): HTMLButtonElement {
  const node = el(
    'button',
    ['btn sm', primary ? 'primary' : '', primary && last ? 'push' : ''].join(' ').trim(),
    label,
  );
  node.type = 'button';
  node.disabled = !!disabled;
  node.addEventListener('click', run);
  return node;
}

function preview(offers: { title: string; company: string }[]): HTMLElement {
  const cell = (text: string) => (text ? el('span', '', text) : el('span', 'missing', 'not read'));
  const list = el('ol', 'offers', el('li', 'head', el('span', '', 'Title'), el('span', '', 'Company')));
  for (const offer of offers.slice(0, PREVIEW)) list.append(el('li', '', cell(offer.title), cell(offer.company)));
  if (offers.length > PREVIEW) list.append(el('li', '', el('span', 'more', `and ${offers.length - PREVIEW} more`)));
  return list;
}

export function renderPanel(root: HTMLElement, view: PanelView, onClose: () => void, onMove: () => void): void {
  const body: Node[] = [
    el(
      'header',
      '',
      logo(),
      el('h2', '', view.title),
      iconButton('swap', 'Move to the other side', onMove),
      iconButton('close', 'Close (Esc)', onClose),
    ),
  ];
  if (view.scope) body.unshift(el('p', 'scope meta', view.scope));
  if (view.text) body.push(el('p', '', view.text));
  for (const note of view.notes ?? []) body.push(el('p', `meta ${note.tone}`, note.text));
  if (view.legend?.length) {
    body.push(el('p', 'legend', ...view.legend.map((kind) => el('span', `chip chip-${kind}`, LEGEND[kind] ?? kind))));
  }
  if (view.offers) body.push(preview(view.offers));
  body.push(el('div', 'row', ...view.actions.map((action, i) => button(action, i === view.actions.length - 1))));
  if (view.hint) body.push(el('p', 'hint meta', view.hint));
  root.replaceChildren(...body);
}
