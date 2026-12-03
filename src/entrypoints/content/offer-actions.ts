import { matchDetails, noReplyHint } from '@/components/match-text';
import type { MatchResult, Status } from '@/lib/matching/types';
import { t } from '@/platform/i18n';
import { sendToBackground } from '@/platform/messages';
import { actionButton } from './elements';

export interface OfferActions {
  save: (status: Extract<Status, 'applied' | 'not-interested'>) => Promise<void>;
  applyAgain: (id: string) => Promise<void>;
  setStatus: (id: string, status: Status) => Promise<void>;
}

export function offerActions(offer: { company: string; title: string; url?: string }): OfferActions {
  return {
    save: async (status) => sendToBackground({ type: 'saveOffer', offer, status }),
    applyAgain: async (id) => sendToBackground({ type: 'applyAgain', id, url: offer.url }),
    setStatus: async (id, status) => sendToBackground({ type: 'setStatus', id, status }),
  };
}

export const openApplication = (id: string) => void sendToBackground({ type: 'openApplication', id });

export const isSettled = (result: MatchResult | null, noReply: number | null) =>
  noReply === null && (result?.level === 'same-offer' || result?.level === 'not-interested');

export function matchTitle(result: MatchResult, noReply: number | null): { title: string; opensApplication: boolean } {
  if (noReply !== null)
    return { title: `${noReplyHint(noReply)}\n\n${t('openApplicationHint')}`, opensApplication: true };
  if (isSettled(result, noReply))
    return { title: `${matchDetails(result)}\n\n${t('openApplicationHint')}`, opensApplication: true };
  return {
    title: `${matchDetails(result)}${result.best.url ? `\n\n${t('openOfferHint')}` : ''}`,
    opensApplication: false,
  };
}

export function actionButtons(
  result: MatchResult | null,
  noReply: number | null,
  actions: OfferActions,
): HTMLButtonElement[] {
  if (isSettled(result, noReply)) return [];
  if (result && noReply !== null) {
    const { id } = result.best;
    return [
      actionButton({
        label: t('actionAppliedAgain'),
        className: 'btn sm primary',
        title: t('actionAppliedAgainHint'),
        run: () => actions.applyAgain(id),
      }),
      actionButton({
        label: t('statusNotInterested'),
        className: 'btn sm',
        title: t('actionNotInterestedEarlierHint'),
        run: () => actions.setStatus(id, 'not-interested'),
      }),
    ];
  }
  return [
    actionButton({
      label: t('actionApplied'),
      className: 'btn sm primary',
      title: t('actionAppliedHint'),
      run: () => actions.save('applied'),
    }),
    actionButton({
      label: t('statusNotInterested'),
      className: 'btn sm',
      title: t('actionNotInterestedHint'),
      run: () => actions.save('not-interested'),
    }),
  ];
}
