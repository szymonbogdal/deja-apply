import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import type { PortalEntry } from '@/lib/config/portals';
import { parseMarkerDate } from '@/lib/dates';
import type { MarkedOffer } from '@/lib/db/markers';
import { findCards, readCard, type CardData } from '@/lib/extract/cards';
import { UI_ATTR } from '@/lib/extract/dom';
import type { OfferData } from '@/lib/matching/types';
import type { Settings } from '@/lib/settings/settings';
import { sendToBackground } from '@/platform/messages';
import { clearAllMarks, clearMark, isRendered, markedCards, renderMark } from './render';

const SCAN_DEBOUNCE_MS = 250;
/** Pages that never stop changing the DOM (carousels, counters, chats) still get a scan this often. */
const SCAN_MAX_WAIT_MS = 1000;

function hashText(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
}

const signature = (data: CardData) =>
  hashText([data.company, data.title, data.url ?? '', data.appliedText ?? '\u0000'].join('\u0001'));

const offerOf = ({ company, title, url }: CardData): OfferData => ({ company, title, url });

function isOwnMutation(record: MutationRecord): boolean {
  const target = record.target instanceof Element ? record.target : record.target.parentElement;
  if (target?.closest(`[${UI_ATTR}]`)) return true;
  if (record.type !== 'childList') return false;
  const nodes = [...record.addedNodes, ...record.removedNodes];
  return nodes.length > 0 && nodes.every((node) => node instanceof Element && node.hasAttribute(UI_ATTR));
}

export class ListMarker {
  private observer = new MutationObserver((records) => {
    if (!records.every(isOwnMutation)) this.schedule();
  });
  private timer: ReturnType<typeof setTimeout> | undefined;
  private firstPendingAt = 0;
  private scanning = false;
  private pending = false;
  private force = false;
  private generation = 0;

  constructor(
    private ctx: ContentScriptContext,
    private entry: PortalEntry,
    private settings: Settings,
  ) {
    ctx.onInvalidated(() => {
      this.observer.disconnect();
      clearTimeout(this.timer);
      clearAllMarks();
    });
  }

  start(): void {
    this.observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    this.schedule({ force: true });
  }

  updateSettings(settings: Settings): void {
    this.settings = settings;
    this.generation++;
    this.schedule({ force: true });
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

  private async scan(force: boolean): Promise<void> {
    const generation = this.generation;
    const base = location.href;
    const cards = findCards(document, this.entry, base);
    const current = new Set(cards);
    for (const card of markedCards()) if (!current.has(card)) clearMark(card);

    const todo: { card: Element; data: CardData; signature: string }[] = [];
    for (const card of cards) {
      const data = readCard(card, this.entry, base);
      if (!data.title || !data.company) {
        clearMark(card);
        continue;
      }
      const sig = signature(data);
      if (force || !isRendered(card, sig)) todo.push({ card, data, signature: sig });
    }
    if (todo.length === 0) return;

    await this.importMarkers(todo.map((t) => t.data));
    const results = await sendToBackground({ type: 'matchOffers', offers: todo.map((t) => offerOf(t.data)) });
    if (this.ctx.isInvalid || generation !== this.generation) return;
    const { dimApplied, showSaveButton } = this.settings;
    todo.forEach(({ card, data, signature }, i) => {
      if (!card.isConnected) return;
      const onSave = showSaveButton ? () => sendToBackground({ type: 'saveOffer', offer: offerOf(data) }) : undefined;
      renderMark(card, signature, results[i] ?? null, { dimApplied, onSave });
    });
  }

  private async importMarkers(cards: CardData[]): Promise<void> {
    if (!this.settings.autoImportPortalMarker) return;
    const offers: MarkedOffer[] = cards
      .filter((data) => data.appliedText !== undefined)
      .map((data) => ({ ...offerOf(data), appliedAt: parseMarkerDate(data.appliedText!) ?? undefined }));
    if (offers.length > 0) await sendToBackground({ type: 'importMarkers', offers });
  }
}
