import baseCss from '@/assets/style.css?inline';
import { el, iconButton, logo } from '../elements';
import { CARD_CSS, dock } from '../own-ui';

export interface NoticeActions {
  onCheck: () => void;
  onClose: () => void;
}

export function renderMarkerNotice(proposal: string, { onCheck, onClose }: NoticeActions): void {
  const check = el('button', 'btn sm primary', 'Check');
  check.type = 'button';
  check.addEventListener('click', onCheck);
  const card = el(
    'section',
    'card',
    el(
      'header',
      '',
      logo(),
      el('h2', '', '“Applied” marker found'),
      iconButton('close', 'Hide until the page reloads', onClose),
    ),
    el(
      'p',
      '',
      'This site seems to mark the offers you have applied to. Check the marker, and DejaApply saves those applications too.',
    ),
    el('div', 'row', check),
  );
  dock.slot('notice', [proposal]).replaceChildren(el('style', '', baseCss + CARD_CSS), el('div', 'ui', card));
}

export function removeMarkerNotice(): void {
  dock.remove('notice');
}
