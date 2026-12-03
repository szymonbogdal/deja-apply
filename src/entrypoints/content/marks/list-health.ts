import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { listSelectors, type PortalEntry } from '@/lib/config/portals';
import { checkListPage } from '@/lib/health/check';
import { listStoppedWorking, recordListCheck } from '@/lib/health/history';
import { urlKey } from '@/lib/matching/url';
import { loadListHistory, saveListHistory } from '@/platform/storage';

const SETTLE_MS = 4000;

export class ListHealth {
  private page: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private broken = false;

  constructor(
    private ctx: ContentScriptContext,
    private domain: string,
    private entry: PortalEntry | null,
    private onChange: () => void,
  ) {
    ctx.onInvalidated(() => clearTimeout(this.timer));
  }

  get stoppedWorking(): boolean {
    return this.broken;
  }

  updateEntry(domain: string, entry: PortalEntry | null): void {
    this.domain = domain;
    this.entry = entry;
    this.page = null;
  }

  async check(): Promise<void> {
    const page = urlKey(location.href);
    if (page === this.page) return;
    this.page = page;
    clearTimeout(this.timer);
    if (!page || !listSelectors(this.entry)) return this.show(false);
    this.timer = setTimeout(() => void this.judge(page), SETTLE_MS);
    this.show(listStoppedWorking(await loadListHistory(this.domain)));
  }

  private async judge(page: string): Promise<void> {
    if (this.ctx.isInvalid || page !== this.page || !this.entry) return;
    const { domain } = this;
    const check = checkListPage(document, this.entry, location.href);
    const before = await loadListHistory(domain);
    const history = recordListCheck(before, check, page, new Date().toISOString());
    if (history !== before) await saveListHistory(domain, history);
    if (!this.ctx.isInvalid && page === this.page) this.show(listStoppedWorking(history));
  }

  private show(broken: boolean): void {
    if (broken === this.broken) return;
    this.broken = broken;
    this.onChange();
  }
}
