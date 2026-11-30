import { createApplication } from '@/lib/db/applications';
import { matchOffers } from '@/lib/db/matching';
import type { DejaApplyDb } from '@/lib/db/schema';
import type { OfferData } from '@/lib/matching/types';
import {
  addPending,
  linkOpenedTab,
  pendingsForTab,
  unlinkTab,
  withoutExpired,
  withoutOffer,
  type PendingApplication,
  type PendingDecision,
} from '@/lib/pending/pending';
import { loadPendings, savePendings } from '@/platform/session';

type Change = (pendings: PendingApplication[]) => PendingApplication[] | Promise<PendingApplication[]>;

/**
 * Tab events and messages change the pending applications concurrently, and a new tab opened by the "Apply" button
 * must see the pending application its click created: every change waits for the previous one.
 */
export class PendingApplications {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private db: DejaApplyDb,
    private onChange: () => void,
  ) {}

  async count(): Promise<number> {
    return withoutExpired(await loadPendings(), Date.now()).length;
  }

  list(): Promise<PendingApplication[]> {
    return this.update((pendings) => pendings);
  }

  async forTab(tabId: number): Promise<PendingApplication[]> {
    return pendingsForTab(await this.list(), tabId);
  }

  async isLinked(tabId: number): Promise<boolean> {
    return (await this.list()).some((pending) => pending.tabIds.includes(tabId));
  }

  async track(offer: OfferData, tabId: number): Promise<void> {
    await this.update(async (pendings) =>
      (await this.isSaved(offer)) ? pendings : addPending(pendings, offer, tabId, Date.now()),
    );
  }

  async linkOpenedTab(openerTabId: number, tabId: number): Promise<void> {
    await this.update((pendings) => linkOpenedTab(pendings, openerTabId, tabId));
  }

  async unlinkTab(tabId: number): Promise<void> {
    await this.update((pendings) => unlinkTab(pendings, tabId));
  }

  async forgetOffer(offer: OfferData): Promise<void> {
    await this.update((pendings) => withoutOffer(pendings, offer));
  }

  async decide(id: string, decision: PendingDecision): Promise<void> {
    await this.update(async (pendings) => {
      const pending = pendings.find((p) => p.id === id);
      if (!pending) return pendings;
      if (decision !== 'dismiss') {
        const { company, title, url } = pending.offer;
        await createApplication(this.db, { company, title, status: decision, urls: url ? [url] : [] });
      }
      return pendings.filter((p) => p !== pending);
    });
  }

  private async isSaved(offer: OfferData): Promise<boolean> {
    const [result] = await matchOffers(this.db, [offer]);
    return result?.level === 'same-offer' || result?.level === 'not-interested';
  }

  private update(change: Change): Promise<PendingApplication[]> {
    const run = this.queue.then(async () => {
      const stored = await loadPendings();
      const current = withoutExpired(stored, Date.now());
      const next = await change(current);
      if (next !== stored) {
        await savePendings(next);
        this.onChange();
      }
      return next;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}
