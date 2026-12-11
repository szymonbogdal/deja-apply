import { matchDetails, noReplyHint } from '@/components/match-text';
import { MATCH_SYMBOLS } from '@/lib/matching/describe';
import type { MatchResult, OfferData } from '@/lib/matching/types';
import { t } from '@/platform/i18n';
import { sendToBackground } from '@/platform/messages';
import { actionButton, button, el, externalLink } from './elements';

export type Undo = () => Promise<void>;

export const isSettled = (result: MatchResult | null, noReply: number | null) =>
  noReply === null && (result?.level === 'same-offer' || result?.level === 'not-interested');

function matchTitle(result: MatchResult, noReply: number | null): { title: string; opensApplication: boolean } {
  if (noReply !== null)
    return { title: `${noReplyHint(noReply)}\n\n${t('openApplicationHint')}`, opensApplication: true };
  if (isSettled(result, noReply))
    return { title: `${matchDetails(result)}\n\n${t('openApplicationHint')}`, opensApplication: true };
  return {
    title: `${matchDetails(result)}${result.best.url ? `\n\n${t('openOfferHint')}` : ''}`,
    opensApplication: false,
  };
}

export function matchElement(className: string, result: MatchResult, noReply: number | null): HTMLElement {
  const { title, opensApplication } = matchTitle(result, noReply);
  const { best } = result;
  const symbol = el('i', 'lv-ico', MATCH_SYMBOLS[result.level]);
  let node: HTMLElement;
  if (opensApplication)
    node = button(className, symbol, () => void sendToBackground({ type: 'openApplication', id: best.id }));
  else if (best.url) node = externalLink(className, best.url, symbol);
  else node = el('div', className, symbol);
  node.title = title;
  return node;
}

const save = (offer: OfferData, status: 'applied' | 'not-interested') =>
  sendToBackground({ type: 'saveOffer', offer, status });

export function notInterested(
  result: MatchResult | null,
  noReply: number | null,
  offer: OfferData,
): () => Promise<Undo> {
  if (result && noReply !== null) {
    const { id } = result.best;
    return async () => {
      const before = await sendToBackground({ type: 'setStatus', id, status: 'not-interested' });
      return () => sendToBackground({ type: 'restoreApplications', apps: before });
    };
  }
  return async () => {
    const id = await save(offer, 'not-interested');
    return () => sendToBackground({ type: 'deleteApplication', id });
  };
}

export function actionButtons(
  result: MatchResult | null,
  noReply: number | null,
  offer: OfferData,
): HTMLButtonElement[] {
  if (isSettled(result, noReply)) return [];
  const markNotInterested = async () => void (await notInterested(result, noReply, offer)());
  if (result && noReply !== null) {
    const { id } = result.best;
    return [
      actionButton({
        label: t('actionAppliedAgain'),
        className: 'btn sm primary',
        title: t('actionAppliedAgainHint'),
        run: () => sendToBackground({ type: 'applyAgain', id, url: offer.url }),
      }),
      actionButton({
        label: t('statusNotInterested'),
        className: 'btn sm',
        title: t('actionNotInterestedEarlierHint'),
        run: markNotInterested,
      }),
    ];
  }
  return [
    actionButton({
      label: t('actionApplied'),
      className: 'btn sm primary',
      title: t('actionAppliedHint'),
      run: async () => void (await save(offer, 'applied')),
    }),
    actionButton({
      label: t('statusNotInterested'),
      className: 'btn sm',
      title: t('actionNotInterestedHint'),
      run: markNotInterested,
    }),
  ];
}
