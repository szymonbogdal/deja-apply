import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { listSelectors, type PortalEntry } from '@/lib/config/portals';
import { parseMarkerDate } from '@/lib/dates';
import type { MarkedOffer } from '@/lib/db/markers';
import { findCards, readCard, type CardData } from '@/lib/extract/cards';
import type { OfferData, Status } from '@/lib/matching/types';
import { sendToBackground } from '@/platform/messages';
import { clearAllMarks, clearMark, isRendered, markedCards, renderMark } from './render';

function hashText(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
}

const signature = (data: CardData) =>
  hashText([data.company, data.title, data.url ?? '', data.appliedText ?? '\u0000'].join('\u0001'));

const openApplication = (id: string) => void sendToBackground({ type: 'openApplication', id });

const offerOf = ({ company, title, url }: CardData): OfferData => ({ company, title, url });

export class ListMarker {
  private generation = 0;

  constructor(
    private ctx: ContentScriptContext,
    private entry: PortalEntry | null,
  ) {
    ctx.onInvalidated(clearAllMarks);
  }

  updateEntry(entry: PortalEntry | null): void {
    this.entry = entry;
    this.generation++;
    clearAllMarks();
  }

  async scan(force: boolean): Promise<void> {
    const { generation } = this;
    const entry = listSelectors(this.entry);
    if (!entry) return;
    const base = location.href;
    const cards = findCards(document, entry, base);
    const current = new Set(cards);
    for (const card of markedCards()) if (!current.has(card)) clearMark(card);

    const todo: { card: Element; data: CardData; signature: string }[] = [];
    for (const card of cards) {
      const data = readCard(card, entry, base);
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
    todo.forEach(({ card, data, signature }, i) => {
      if (!card.isConnected) return;
      const result = results[i] ?? null;
      const onSave = () => this.save(offerOf(data), 'applied');
      const onNotInterested = () => this.save(offerOf(data), 'not-interested');
      renderMark(card, signature, result, { onSave, onNotInterested, onOpen: openApplication });
    });
  }

  private async save(offer: OfferData, status: Status): Promise<void> {
    await sendToBackground({ type: 'saveOffer', offer, status });
  }

  private async importMarkers(cards: CardData[]): Promise<void> {
    const offers: MarkedOffer[] = cards
      .filter((data) => data.appliedText !== undefined)
      .map((data) => {
        const marker = parseMarkerDate(data.appliedText!);
        return {
          ...offerOf(data),
          appliedAt: marker?.date,
          ...(marker?.approximate && { approximateDate: data.appliedText }),
        };
      });
    if (offers.length > 0) await sendToBackground({ type: 'importMarkers', offers });
  }
}
