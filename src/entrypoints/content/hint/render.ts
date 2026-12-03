import baseCss from '@/assets/style.css?inline';
import { el, iconButton, logo } from '../elements';
import { CARD_CSS, dock } from '../own-ui';
import { t } from '@/platform/i18n';

export interface NoticeActions {
  onCheck: () => void;
  onClose: () => void;
}

export function renderMarkerNotice(proposal: string, { onCheck, onClose }: NoticeActions): void {
  const check = el('button', 'btn sm primary', t('markerNoticeCheck'));
  check.type = 'button';
  check.addEventListener('click', onCheck);
  const card = el(
    'section',
    'card',
    el('header', '', logo(), el('h2', '', t('markerNoticeTitle')), iconButton('close', t('hideUntilReload'), onClose)),
    el('p', '', t('markerNoticeText')),
    el('div', 'row', check),
  );
  dock.slot('notice', [proposal]).replaceChildren(el('style', '', baseCss + CARD_CSS), el('div', 'ui', card));
}

export function removeMarkerNotice(): void {
  dock.remove('notice');
}
