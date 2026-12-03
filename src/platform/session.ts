import { browser } from 'wxt/browser';
import type { PendingApplication } from '@/lib/pending/pending';
import type { PageHint } from './messages';

const PENDINGS_KEY = 'pendings';
const HINTS_KEY = 'hints';

export async function loadPendings(): Promise<PendingApplication[]> {
  const stored = (await browser.storage.session.get(PENDINGS_KEY))[PENDINGS_KEY];
  return Array.isArray(stored) ? (stored as PendingApplication[]) : [];
}

export async function savePendings(pendings: PendingApplication[]): Promise<void> {
  await browser.storage.session.set({ [PENDINGS_KEY]: pendings });
}

export async function loadHints(): Promise<Record<string, PageHint[]>> {
  const stored = (await browser.storage.session.get(HINTS_KEY))[HINTS_KEY];
  return stored && typeof stored === 'object' ? (stored as Record<string, PageHint[]>) : {};
}

export async function saveHints(hints: Record<string, PageHint[]>): Promise<void> {
  await browser.storage.session.set({ [HINTS_KEY]: hints });
}

export async function shareSessionWithContentScripts(): Promise<void> {
  await browser.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS' });
}

export function watchPendings(onChange: () => void): () => void {
  const listener = (changes: Record<string, unknown>, area: string) => {
    if (area === 'session' && PENDINGS_KEY in changes) onChange();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
