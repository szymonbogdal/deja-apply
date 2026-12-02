import baseCss from '@/assets/style.css?inline';
import type { OfferDirection } from '@/platform/messages';
import { el, iconButton, logo } from '../elements';
import { dock, PILL_CSS } from '../own-ui';

const CSS = `
.steps { display: flex; flex: none; gap: 2px; }
`;

export interface ListPillState {
  undecided: number;
  total: number;
  shortcuts: Record<OfferDirection, string>;
  onStep: (direction: OfferDirection) => void;
}

function stepButton(direction: OfferDirection, { undecided, shortcuts, onStep }: ListPillState): HTMLButtonElement {
  const label = `${direction === 'next' ? 'Next' : 'Previous'} offer without a decision`;
  const shortcut = shortcuts[direction];
  const button = iconButton(direction === 'next' ? 'down' : 'up', shortcut ? `${label} (${shortcut})` : label, () =>
    onStep(direction),
  );
  button.disabled = undecided === 0;
  return button;
}

function pillContent(state: ListPillState): HTMLElement {
  const { undecided, total } = state;
  const [main, sub] =
    undecided > 0
      ? [`${undecided} new ${undecided === 1 ? 'offer' : 'offers'}`, `without a decision, of ${total} on this page`]
      : ['No new offers', `All ${total} on this page have a decision`];
  return el(
    'div',
    'pill',
    logo(),
    el('span', 'text', el('b', '', main), el('span', '', sub)),
    el('span', 'steps', stepButton('previous', state), stepButton('next', state)),
    iconButton('minimize', 'Collapse', () => dock.collapse(true)),
  );
}

export function renderListPill(state: ListPillState): void {
  const shadow = dock.slot('list');
  shadow.replaceChildren(el('style', '', baseCss + PILL_CSS + CSS), el('div', 'ui', pillContent(state)));
}

export function removeListPill(): void {
  dock.remove('list');
}
