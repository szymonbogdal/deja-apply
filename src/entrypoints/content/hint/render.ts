import { t } from '@/platform/i18n';
import { button, cardHeader, el, iconButton } from '../elements';
import { CARD_CSS, dock } from '../own-ui';

interface NoticeActions {
  onCheck: () => void;
  onClose: () => void;
}

export function renderMarkerNotice(proposal: string, { onCheck, onClose }: NoticeActions): void {
  const card = el(
    'section',
    'card',
    cardHeader(t('markerNoticeTitle'), iconButton('close', t('hideUntilReload'), onClose)),
    el('p', '', t('markerNoticeText')),
    el('div', 'row', button('btn sm primary', t('markerNoticeCheck'), onCheck)),
  );
  dock.show('notice', CARD_CSS, card, [proposal]);
}

export function removeMarkerNotice(): void {
  dock.remove('notice');
}
