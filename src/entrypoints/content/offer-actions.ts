import { matchDetails, noReplyHint } from '@/components/match-text';
import type { Application, MatchResult, OfferData, Status } from '@/lib/matching/types';
import { t } from '@/platform/i18n';
import { sendToBackground } from '@/platform/messages';
import { actionButton } from './elements';

export interface OfferActions {
  offer: OfferData;
  save: (status: Extract<Status, 'applied' | 'not-interested'>) => Promise<string>;
  applyAgain: (id: string) => Promise<void>;
  setStatus: (id: string, status: Status) => Promise<Application[]>;
}

export type Undo = () => Promise<void>;

export function offerActions(offer: OfferData): OfferActions {
  return {
    offer,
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

export function notInterested(
  result: MatchResult | null,
  noReply: number | null,
  actions: OfferActions,
): () => Promise<Undo> {
  if (result && noReply !== null) {
    const { id } = result.best;
    return async () => {
      const before = await actions.setStatus(id, 'not-interested');
      return () => sendToBackground({ type: 'restoreApplications', apps: before });
    };
  }
  return async () => {
    const id = await actions.save('not-interested');
    return () => sendToBackground({ type: 'deleteApplication', id });
  };
}

export function actionButtons(
  result: MatchResult | null,
  noReply: number | null,
  actions: OfferActions,
): HTMLButtonElement[] {
  if (isSettled(result, noReply)) return [];
  const markNotInterested = async () => void (await notInterested(result, noReply, actions)());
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
        run: markNotInterested,
      }),
    ];
  }
  return [
    actionButton({
      label: t('actionApplied'),
      className: 'btn sm primary',
      title: t('actionAppliedHint'),
      run: async () => void (await actions.save('applied')),
    }),
    actionButton({
      label: t('statusNotInterested'),
      className: 'btn sm',
      title: t('actionNotInterestedHint'),
      run: markNotInterested,
    }),
  ];
}
