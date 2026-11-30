import { normalizeCompany, normalizeTitle } from '../matching/normalize';
import type { OfferData } from '../matching/types';

const PENDING_TTL_MS = 24 * 60 * 60 * 1000;

export type PendingDecision = 'applied' | 'not-interested' | 'dismiss';

export interface PendingApplication {
  id: string;
  offer: OfferData;
  tabIds: number[];
  createdAt: number;
}

const offerKey = ({ company, title }: OfferData) => `${normalizeCompany(company)}\u0001${normalizeTitle(title)}`;

export function addPending(
  pendings: PendingApplication[],
  offer: OfferData,
  tabId: number,
  now: number,
): PendingApplication[] {
  const key = offerKey(offer);
  const same = pendings.find((pending) => offerKey(pending.offer) === key);
  if (!same) return [...pendings, { id: crypto.randomUUID(), offer, tabIds: [tabId], createdAt: now }];
  if (same.tabIds.includes(tabId)) return pendings;
  return pendings.map((pending) => (pending === same ? { ...pending, tabIds: [...pending.tabIds, tabId] } : pending));
}

function changeTabs(
  pendings: PendingApplication[],
  change: (tabIds: number[]) => number[] | null,
): PendingApplication[] {
  let changed = false;
  const next = pendings.map((pending) => {
    const tabIds = change(pending.tabIds);
    if (!tabIds) return pending;
    changed = true;
    return { ...pending, tabIds };
  });
  return changed ? next : pendings;
}

export const linkOpenedTab = (pendings: PendingApplication[], openerTabId: number, tabId: number) =>
  changeTabs(pendings, (ids) => (ids.includes(openerTabId) && !ids.includes(tabId) ? [...ids, tabId] : null));

export const unlinkTab = (pendings: PendingApplication[], tabId: number) =>
  changeTabs(pendings, (ids) => (ids.includes(tabId) ? ids.filter((id) => id !== tabId) : null));

export function withoutExpired(pendings: PendingApplication[], now: number): PendingApplication[] {
  const fresh = pendings.filter((pending) => now - pending.createdAt < PENDING_TTL_MS);
  return fresh.length === pendings.length ? pendings : fresh;
}

export function withoutOffer(pendings: PendingApplication[], offer: OfferData): PendingApplication[] {
  const key = offerKey(offer);
  const rest = pendings.filter((pending) => offerKey(pending.offer) !== key);
  return rest.length === pendings.length ? pendings : rest;
}

export const pendingsForTab = (pendings: PendingApplication[], tabId: number) =>
  pendings.filter((pending) => pending.tabIds.length === 0 || pending.tabIds.includes(tabId));
