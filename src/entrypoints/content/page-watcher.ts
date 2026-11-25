import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { UI_ATTR } from '@/lib/extract/dom';

const SCAN_DEBOUNCE_MS = 250;
const SCAN_MAX_WAIT_MS = 1000;

function isOwnMutation(record: MutationRecord): boolean {
  const target = record.target instanceof Element ? record.target : record.target.parentElement;
  if (target?.closest(`[${UI_ATTR}]`)) return true;
  if (record.type !== 'childList') return false;
  const nodes = [...record.addedNodes, ...record.removedNodes];
  return nodes.length > 0 && nodes.every((node) => node instanceof Element && node.hasAttribute(UI_ATTR));
}

export class PageWatcher {
  private observer = new MutationObserver((records) => {
    if (!records.every(isOwnMutation)) this.schedule();
  });
  private timer: ReturnType<typeof setTimeout> | undefined;
  private firstPendingAt = 0;
  private scanning = false;
  private pending = false;
  private force = false;

  constructor(
    private ctx: ContentScriptContext,
    private scan: (force: boolean) => Promise<void>,
  ) {
    ctx.onInvalidated(() => {
      this.observer.disconnect();
      clearTimeout(this.timer);
    });
  }

  start(): void {
    this.observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    this.refresh();
  }

  refresh(): void {
    this.schedule({ force: true });
  }

  private schedule({ force = false } = {}): void {
    if (force) this.force = true;
    const now = Date.now();
    if (this.timer !== undefined) {
      if (now - this.firstPendingAt >= SCAN_MAX_WAIT_MS) return;
      clearTimeout(this.timer);
    } else {
      this.firstPendingAt = now;
    }
    const delay = Math.min(SCAN_DEBOUNCE_MS, Math.max(0, this.firstPendingAt + SCAN_MAX_WAIT_MS - now));
    // Reading `isInvalid` is what lets WXT notice that the extension was reloaded and run the cleanup.
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!this.ctx.isInvalid) void this.run();
    }, delay);
  }

  private async run(): Promise<void> {
    if (this.scanning) {
      this.pending = true;
      return;
    }
    this.scanning = true;
    try {
      do {
        this.pending = false;
        const force = this.force;
        this.force = false;
        await this.scan(force);
      } while (this.pending && !this.ctx.isInvalid);
    } catch (error) {
      if (!this.ctx.isInvalid) console.warn('[DejaApply]', error);
    } finally {
      this.scanning = false;
    }
  }
}
