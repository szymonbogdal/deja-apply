import { browser } from 'wxt/browser';
import type { PageHint } from '@/platform/messages';
import { loadHints, saveHints } from '@/platform/session';

const BADGE_COLOR = '#ea580c';

const HINT_LINES: Record<PageHint, string> = {
  marker: '“Applied” marker found: finish setting up this site',
  list: 'Offer lists here stopped working: fix them from this menu',
};

function title(hints: PageHint[], pendings: number): string {
  const name = browser.runtime.getManifest().name;
  const lines = [
    ...(pendings > 0 ? [`${pendings === 1 ? '1 offer' : `${pendings} offers`} to confirm: did you apply?`] : []),
    ...hints.map((hint) => HINT_LINES[hint]),
  ];
  return lines.length > 0 ? `${name}: ${lines.join('\n')}` : name;
}

const badgeText = (count: number) => (count > 0 ? String(count) : '');

/**
 * The badge counts what waits for the user's decision: the hints of a tab and the pending applications of all tabs.
 * A tab that reported hints gets its own text, the others show the global one.
 */
export class ActionBadge {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private pendingCount: () => Promise<number>) {}

  async init(): Promise<void> {
    await browser.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
    await browser.action.setBadgeTextColor({ color: '#ffffff' });
  }

  showHints(tabId: number, hints: PageHint[]): Promise<void> {
    return this.enqueue(async () => {
      const all = await loadHints();
      if ((all[tabId] ?? []).join() === hints.join()) return;
      all[tabId] = hints;
      await saveHints(all);
      await this.showTab(tabId, hints, await this.pendingCount());
    });
  }

  forgetTab(tabId: number): Promise<void> {
    return this.enqueue(async () => {
      const all = await loadHints();
      if (!(tabId in all)) return;
      delete all[tabId];
      await saveHints(all);
    });
  }

  showPendings(): Promise<void> {
    return this.enqueue(async () => {
      const pendings = await this.pendingCount();
      await browser.action.setBadgeText({ text: badgeText(pendings) });
      await browser.action.setTitle({ title: title([], pendings) });
      const all = await loadHints();
      for (const [tabId, hints] of Object.entries(all)) await this.showTab(Number(tabId), hints, pendings);
    });
  }

  private async showTab(tabId: number, hints: PageHint[], pendings: number): Promise<void> {
    try {
      await browser.action.setBadgeText({ tabId, text: badgeText(hints.length + pendings) });
      await browser.action.setTitle({ tabId, title: title(hints, pendings) });
    } catch {
      // The tab was closed meanwhile.
    }
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const run = this.queue.then(task);
    this.queue = run.catch((error: unknown) => console.warn('[DejaApply]', error));
    return run;
  }
}
