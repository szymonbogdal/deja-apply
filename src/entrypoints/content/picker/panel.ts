import { el, iconButton, logo } from '../elements';
import type { HighlightKind } from './highlights';
import { t, tn } from '@/platform/i18n';

export interface PanelAction {
  label: string;
  run: () => void;
  primary?: boolean;
  disabled?: boolean;
}

export interface PanelChoice {
  label: string;
  options: { text: string; selected: boolean; pick: () => void }[];
}

export interface PanelView {
  scope?: string;
  title: string;
  text?: string;
  notes?: { text: string; tone: 'ok' | 'warn' | 'err' }[];
  choice?: PanelChoice;
  legend?: HighlightKind[];
  offers?: { title: string; company: string }[];
  actions: PanelAction[];
  hint?: string;
}

const LEGEND: Partial<Record<HighlightKind, string>> = {
  card: t('legendOffer'),
  title: t('legendTitle'),
  company: t('wizardCompany'),
  applied: t('appliedMarker'),
  apply: t('applyButton'),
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

function choice({ label, options }: PanelChoice): HTMLElement {
  const group = el('fieldset', 'choice', el('legend', 'meta', label));
  for (const option of options) {
    const input = el('input');
    input.type = 'radio';
    input.name = 'choice';
    input.checked = option.selected;
    input.addEventListener('change', option.pick);
    group.append(el('label', '', input, el('span', '', option.text)));
  }
  return group;
}

function preview(offers: { title: string; company: string }[]): HTMLElement {
  const cell = (text: string) => (text ? el('span', '', text) : el('span', 'missing', t('previewNotRead')));
  const list = el(
    'ol',
    'offers',
    el('li', 'head', el('span', '', t('legendTitle')), el('span', '', t('wizardCompany'))),
  );
  for (const offer of offers.slice(0, PREVIEW)) list.append(el('li', '', cell(offer.title), cell(offer.company)));
  if (offers.length > PREVIEW)
    list.append(el('li', '', el('span', 'more', tn('previewMore', offers.length - PREVIEW))));
  return list;
}

export function renderPanel(root: HTMLElement, view: PanelView, onClose: () => void, onMove: () => void): void {
  const body: Node[] = [
    el(
      'header',
      '',
      logo(),
      el('h2', '', view.title),
      iconButton('swap', t('panelMove'), onMove),
      iconButton('close', t('panelClose'), onClose),
    ),
  ];
  if (view.scope) body.unshift(el('p', 'scope meta', view.scope));
  if (view.text) body.push(el('p', '', view.text));
  for (const note of view.notes ?? []) body.push(el('p', `meta ${note.tone}`, note.text));
  if (view.choice) body.push(choice(view.choice));
  if (view.legend?.length) {
    body.push(el('p', 'legend', ...view.legend.map((kind) => el('span', `chip chip-${kind}`, LEGEND[kind] ?? kind))));
  }
  if (view.offers) body.push(preview(view.offers));
  body.push(el('div', 'row', ...view.actions.map((action, i) => button(action, i === view.actions.length - 1))));
  if (view.hint) body.push(el('p', 'hint meta', view.hint));
  // Choosing a reading rebuilds the panel; keeping the focus lets the arrows go on choosing instead of widening.
  const choosing = (root.getRootNode() as ShadowRoot).activeElement instanceof HTMLInputElement;
  root.replaceChildren(...body);
  if (choosing) root.querySelector<HTMLInputElement>('input:checked')?.focus();
}
