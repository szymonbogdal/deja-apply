import { matchDetails, noReplyHint, OPEN_APPLICATION_HINT, OPEN_OFFER_HINT } from '@/lib/matching/describe';
import type { MatchResult, Status } from '@/lib/matching/types';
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
  if (noReply !== null) return { title: `${noReplyHint(noReply)}\n\n${OPEN_APPLICATION_HINT}`, opensApplication: true };
  if (isSettled(result, noReply))
    return { title: `${matchDetails(result)}\n\n${OPEN_APPLICATION_HINT}`, opensApplication: true };
  return {
    title: `${matchDetails(result)}${result.best.url ? `\n\n${OPEN_OFFER_HINT}` : ''}`,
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
        label: '✓ Applied again',
        className: 'btn sm primary',
        title: 'Save that you applied again today; the earlier date goes to the notes',
        run: () => actions.applyAgain(id),
      }),
      actionButton({
        label: 'Not interested',
        className: 'btn sm',
        title: 'Mark your earlier application as not interested',
        run: () => actions.setStatus(id, 'not-interested'),
      }),
    ];
  }
  return [
    actionButton({
      label: '✓ Applied',
      className: 'btn sm primary',
      title: 'Save this offer as applied today',
      run: () => actions.save('applied'),
    }),
    actionButton({
      label: 'Not interested',
      className: 'btn sm',
      title: 'Mark this offer as not interested, so you can skip it on other job boards too',
      run: () => actions.save('not-interested'),
    }),
  ];
}
