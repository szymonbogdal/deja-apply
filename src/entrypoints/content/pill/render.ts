import { matchHeadline } from '@/components/match-text';
import type { MatchResult, OfferData } from '@/lib/matching/types';
import { t } from '@/platform/i18n';
import { button, el, logo } from '../elements';
import { actionButtons, matchElement } from '../offer-actions';
import { collapseButton, dock, PILL_CSS } from '../own-ui';

const CSS = `
.pill[class*='lv-'] { border-color: color-mix(in srgb, var(--lv) 55%, var(--line)); }
.pill.no-reply { border-style: dashed; }
.pill .lv-ico { width: 24px; height: 24px; border-radius: 8px; font-size: 13px; }
.pill.no-reply .lv-ico { background: var(--surface-2); color: var(--lv); outline: 1.5px dashed var(--lv); outline-offset: -1.5px; }
.summary { display: flex; align-items: center; gap: 8px; min-width: 0; margin: -4px 0 -4px -4px; padding: 4px 8px 4px 4px;
  border: 0; border-radius: var(--radius-sm); background: none; color: inherit; text-align: left; text-decoration: none; cursor: help; }
a.summary, button.summary { cursor: pointer; }
a.summary:hover, button.summary:hover { background: var(--surface-2); }
.actions { display: flex; flex: none; gap: 6px; }
`;

interface PillState {
  result: MatchResult | null;
  offer: OfferData | null;
  actionOffer: OfferData | null;
  onSetUp?: () => void;
}

const text = (main: string, sub: string) => el('span', 'text', el('b', '', main), el('span', '', sub));

function matchSummary(result: MatchResult): { summary: HTMLElement; noReply: number | null } {
  const { main, sub, noReply } = matchHeadline(result);
  const { best } = result;
  const summary = matchElement('summary', result, noReply);
  summary.append(text(main, [sub, best.company, best.title].filter(Boolean).join(' · ')));
  return { summary, noReply };
}

function pillContent({ result, offer, actionOffer, onSetUp }: PillState): HTMLElement {
  const pill = el('div', 'pill');
  let noReply: number | null = null;
  if (result) {
    const match = matchSummary(result);
    noReply = match.noReply;
    pill.classList.add(`lv-${result.level}`);
    pill.classList.toggle('no-reply', noReply !== null);
    pill.append(match.summary);
  } else if (offer) {
    pill.append(logo(), text(t('pillNotSaved'), `${offer.company} · ${offer.title}`));
  } else if (onSetUp) {
    const setUp = button('btn sm primary', t('pillSetUp'), onSetUp);
    setUp.title = t('pillSetUpHint');
    pill.append(logo(), text(t('pillCannotRead'), t('pillNotSetUp')), setUp);
  }
  if (actionOffer) pill.append(el('span', 'actions', ...actionButtons(result, noReply, actionOffer)));
  pill.append(collapseButton());
  return pill;
}

export function renderPill(state: PillState): void {
  if (!state.result && !state.offer && !state.onSetUp) return removePill();
  dock.setLevel(state.result?.level ?? null);
  dock.show('pill', PILL_CSS + CSS, pillContent(state));
}

export function removePill(): void {
  dock.setLevel(null);
  dock.remove('pill');
}
