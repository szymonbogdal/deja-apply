import baseCss from '@/assets/style.css?inline';
import type { OfferData } from '@/lib/matching/types';
import { t, tn } from '@/platform/i18n';
import type { OfferCommand, OfferDirection } from '@/platform/messages';
import { actionButton, el, iconButton, logo } from '../elements';
import { dock, PILL_CSS } from '../own-ui';

const CSS = `
.steps { display: flex; flex: none; gap: 2px; }
`;

export interface Undoable {
  key: string;
  offer: OfferData;
  undo: () => Promise<void>;
}

interface ListPillState {
  undecided: number;
  total: number;
  shortcuts: Record<OfferCommand, string>;
  undoable: Undoable | null;
  onStep: (direction: OfferDirection) => void;
}

const withShortcut = (label: string, shortcut: string) => (shortcut ? t('withShortcut', label, shortcut) : label);

function stepButton(direction: OfferDirection, { undecided, shortcuts, onStep }: ListPillState): HTMLButtonElement {
  const label = direction === 'next' ? t('navigatorNext') : t('navigatorPrevious');
  const hints = [t('navigatorOpenHint')];
  if (shortcuts['not-interested']) hints.push(t('navigatorNotInterestedHint', shortcuts['not-interested']));
  const button = iconButton(
    direction === 'next' ? 'down' : 'up',
    [withShortcut(label, shortcuts[direction]), ...hints].join('\n'),
    () => onStep(direction),
  );
  button.disabled = undecided === 0;
  return button;
}

function text({ undecided, total, undoable }: ListPillState): HTMLElement {
  if (undoable) {
    const { title, company } = undoable.offer;
    return el('span', 'text', el('b', '', t('navigatorMarkedNotInterested')), el('span', '', `${title} · ${company}`));
  }
  const [main, sub] =
    undecided > 0
      ? [tn('navigatorNewOffers', undecided), tn('navigatorOfTotal', total)]
      : [t('navigatorNoNewOffers'), tn('navigatorAllDecided', total)];
  return el('span', 'text', el('b', '', main), el('span', '', sub));
}

function pillContent(state: ListPillState): HTMLElement {
  const pill = el('div', 'pill', logo(), text(state));
  if (state.undoable)
    pill.append(actionButton({ label: t('undo'), className: 'btn sm', title: '', run: state.undoable.undo }));
  pill.append(
    el('span', 'steps', stepButton('previous', state), stepButton('next', state)),
    iconButton('minimize', t('collapse'), () => dock.collapse(true)),
  );
  return pill;
}

export function renderListPill(state: ListPillState): void {
  const shadow = dock.slot('list', state.undoable ? [state.undoable.key] : []);
  shadow.replaceChildren(el('style', '', baseCss + PILL_CSS + CSS), el('div', 'ui', pillContent(state)));
}

export function removeListPill(): void {
  dock.remove('list');
}
