import { browser, type Browser } from 'wxt/browser';
import type { MarkedOffer } from '@/lib/db/markers';
import type { Application, MatchResult, OfferData, Status } from '@/lib/matching/types';
import type { PendingApplication, PendingDecision } from '@/lib/pending/pending';

type BackgroundRequest =
  | { type: 'matchOffers'; offers: OfferData[] }
  | { type: 'importMarkers'; offers: MarkedOffer[] }
  | { type: 'saveOffer'; offer: OfferData; status: Status }
  | { type: 'applyAgain'; id: string; url?: string }
  | { type: 'setStatus'; id: string; status: Status }
  | { type: 'deleteApplication'; id: string }
  | { type: 'restoreApplications'; apps: Application[] }
  | { type: 'openApplication'; id: string }
  | { type: 'showHints'; hints: PageHint[] }
  | { type: 'listCompanies' }
  | { type: 'openSiteAccess'; domain: string }
  | { type: 'trackApply'; offer: OfferData }
  | { type: 'pendingsForTab' }
  | { type: 'listPendings' }
  | { type: 'decidePending'; id: string; decision: PendingDecision }
  | { type: 'offerShortcuts' };

interface BackgroundResponses {
  matchOffers: (MatchResult | null)[];
  importMarkers: { created: number; updated: number };
  saveOffer: string;
  applyAgain: void;
  setStatus: Application[];
  deleteApplication: void;
  restoreApplications: void;
  openApplication: void;
  showHints: void;
  listCompanies: string[];
  openSiteAccess: boolean;
  trackApply: void;
  pendingsForTab: PendingApplication[];
  listPendings: PendingApplication[];
  decidePending: void;
  offerShortcuts: Record<OfferCommand, string>;
}

export type OfferSetup = 'unread' | 'apply';

export type PageHint = 'marker' | 'list';

export type PickerMode = 'list' | 'offer' | 'marker';

export type OfferDirection = 'next' | 'previous';

export type OfferCommand = OfferDirection | 'not-interested';

type TabRequest =
  | { type: 'openPicker'; mode: PickerMode }
  | { type: 'pageHints' }
  | { type: 'offerCommand'; command: OfferCommand }
  | { type: 'ping' };

interface TabResponses {
  openPicker: void;
  pageHints: { marker: boolean; offerSetup: OfferSetup | null };
  offerCommand: void;
  ping: void;
}

type Envelope<T> = { ok: true; data: T } | { ok: false; error: string };

function unwrap<T>(response: Envelope<T> | undefined): T {
  if (!response) throw new Error('No response from the extension.');
  if (!response.ok) throw new Error(response.error);
  return response.data;
}

export async function sendToBackground<T extends BackgroundRequest>(
  request: T,
): Promise<BackgroundResponses[T['type']]> {
  return unwrap(await browser.runtime.sendMessage(request));
}

export async function sendToTab<T extends TabRequest>(tabId: number, request: T): Promise<TabResponses[T['type']]> {
  return unwrap(await browser.tabs.sendMessage(tabId, request));
}

type Handlers<Request extends { type: string }, Responses extends Record<Request['type'], unknown>> = {
  [K in Request['type']]: (
    request: Extract<Request, { type: K }>,
    sender: Browser.runtime.MessageSender,
  ) => Promise<Responses[K]>;
};

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

function handle<Request extends { type: string }>(
  handlers: Record<string, unknown>,
  describe: (error: unknown) => string = errorMessage,
): () => void {
  const listener = (
    request: Request,
    sender: Browser.runtime.MessageSender,
    sendResponse: (response: Envelope<unknown>) => void,
  ) => {
    const handler = handlers[request?.type] as
      ((request: Request, sender: Browser.runtime.MessageSender) => Promise<unknown>) | undefined;
    if (!handler) return false;
    handler(request, sender).then(
      (data) => sendResponse({ ok: true, data }),
      (error: unknown) => sendResponse({ ok: false, error: describe(error) }),
    );
    return true;
  };
  browser.runtime.onMessage.addListener(listener);
  return () => browser.runtime.onMessage.removeListener(listener);
}

export function handleBackgroundRequests(
  describe: (error: unknown) => string,
  handlers: Handlers<BackgroundRequest, BackgroundResponses>,
): void {
  handle<BackgroundRequest>(handlers, describe);
}

export function handleTabRequests(handlers: Handlers<TabRequest, TabResponses>): () => void {
  return handle<TabRequest>(handlers);
}
