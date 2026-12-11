import { createApplication } from '@/lib/db/applications';
import { matchOffers } from '@/lib/db/matching';
import type { DejaApplyDb } from '@/lib/db/schema';
import type { MatchLevel, OfferData } from '@/lib/matching/types';
import {
  addPending,
  linkOpenedTab,
  pendingsForTab,
  unlinkTab,
  withoutExpired,
  type PendingApplication,
  type PendingDecision,
} from '@/lib/pending/pending';
import { loadPendings, savePendings } from '@/platform/session';

const isSaved = (level: MatchLevel | undefined) => level === 'same-offer' || level === 'not-interested';

type Change = (pendings: PendingApplication[]) => PendingApplication[] | Promise<PendingApplication[]>;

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

  async dropExpired(): Promise<void> {
    await this.update((pendings) => pendings);
  }

  async forTab(tabId: number): Promise<PendingApplication[]> {
    return pendingsForTab(await this.list(), tabId);
  }

  async isLinked(tabId: number): Promise<boolean> {
    return (await this.list()).some((pending) => pending.tabIds.includes(tabId));
  }

  async track(offer: OfferData, tabId: number): Promise<void> {
    await this.update(async (pendings) =>
      isSaved(await this.matchLevel(offer)) ? pendings : addPending(pendings, offer, tabId, Date.now()),
    );
  }

  async linkOpenedTab(openerTabId: number, tabId: number): Promise<void> {
    await this.update((pendings) => linkOpenedTab(pendings, openerTabId, tabId));
  }

  async unlinkTab(tabId: number): Promise<void> {
    await this.update((pendings) => unlinkTab(pendings, tabId));
  }

  async forgetSaved(): Promise<void> {
    await this.update(async (pendings) => {
      const results = await matchOffers(
        this.db,
        pendings.map(({ offer }) => offer),
      );
      const open = pendings.filter((_, i) => !isSaved(results[i]?.level));
      return open.length === pendings.length ? pendings : open;
    });
  }

  async decide(id: string, decision: PendingDecision): Promise<void> {
    await this.update(async (pendings) => {
      const pending = pendings.find((p) => p.id === id);
      if (!pending) return pendings;
      const level = await this.matchLevel(pending.offer);
      if (decision !== 'dismiss' && level !== 'same-offer' && level !== decision) {
        const { company, title, url } = pending.offer;
        await createApplication(this.db, { company, title, status: decision, urls: url ? [url] : [] });
      }
      return pendings.filter((p) => p !== pending);
    });
  }

  private async matchLevel(offer: OfferData): Promise<MatchLevel | undefined> {
    const [result] = await matchOffers(this.db, [offer]);
    return result?.level;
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
