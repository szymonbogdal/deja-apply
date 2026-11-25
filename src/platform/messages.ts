import { browser } from 'wxt/browser';
import type { MarkedOffer } from '@/lib/db/markers';
import type { MatchResult, OfferData } from '@/lib/matching/types';

type BackgroundRequest =
  | { type: 'matchOffers'; offers: OfferData[] }
  | { type: 'importMarkers'; offers: MarkedOffer[] }
  | { type: 'saveOffer'; offer: OfferData };

interface BackgroundResponses {
  matchOffers: (MatchResult | null)[];
  importMarkers: { created: number; updated: number };
  saveOffer: void;
}

type Envelope<T> = { ok: true; data: T } | { ok: false; error: string };

export async function sendToBackground<T extends BackgroundRequest>(
  request: T,
): Promise<BackgroundResponses[T['type']]> {
  const response = (await browser.runtime.sendMessage(request)) as Envelope<BackgroundResponses[T['type']]> | undefined;
  if (!response) throw new Error('No response from the extension.');
  if (!response.ok) throw new Error(response.error);
  return response.data;
}

type Handlers = {
  [K in BackgroundRequest['type']]: (
    request: Extract<BackgroundRequest, { type: K }>,
  ) => Promise<BackgroundResponses[K]>;
};

export function handleBackgroundRequests(handlers: Handlers): void {
  browser.runtime.onMessage.addListener((request: BackgroundRequest, _sender, sendResponse) => {
    const handler = handlers[request?.type] as ((request: BackgroundRequest) => Promise<unknown>) | undefined;
    if (!handler) return false;
    handler(request).then(
      (data) => sendResponse({ ok: true, data }),
      (error: unknown) => sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
    );
    return true;
  });
}
