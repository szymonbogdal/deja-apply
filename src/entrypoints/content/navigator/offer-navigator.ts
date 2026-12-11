import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { listSelectors, type PortalEntry } from '@/lib/config/portals';
import { looksLikeOfferPage } from '@/lib/detect/offer-page';
import { offerAnchor } from '@/lib/extract/cards';
import type { OfferData } from '@/lib/matching/types';
import { sendToBackground, type OfferCommand, type OfferDirection } from '@/platform/messages';
import { flashCard, markedCards, takeDismissal, undecidedCards } from '../marks/render';
import type { Undo } from '../offer-actions';
import { removeListPill, renderListPill, type Undoable } from './render';

const SCROLL_MS = 1000;
const UNDO_MS = 8000;

const isFollowing = (from: Element, card: Element) =>
  !!(from.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING);

function isOnScreen(card: Element): boolean {
  const { top, bottom } = card.getBoundingClientRect();
  return bottom > 0 && top < innerHeight;
}

export class OfferNavigator {
  private current: Element | null = null;
  private steppedAt = 0;
  private rendered = '';
  private active = false;
  private shortcuts: Promise<Record<OfferCommand, string>> | null = null;
  private undoable: Undoable | null = null;
  private undoTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private ctx: ContentScriptContext,
    private entry: PortalEntry | null,
  ) {
    ctx.onInvalidated(() => {
      clearTimeout(this.undoTimer);
      removeListPill();
    });
  }

  updateEntry(entry: PortalEntry | null): void {
    this.entry = entry;
    this.current = null;
  }

  async update(): Promise<void> {
    const total = markedCards().length;
    const list = listSelectors(this.entry);
    this.active = total > 0 && list !== null && !looksLikeOfferPage(document, list, location.href);
    if (!this.active) {
      this.rendered = '';
      return removeListPill();
    }
    const undecided = undecidedCards().length;
    this.shortcuts ??= sendToBackground({ type: 'offerShortcuts' }).catch(() => ({
      next: '',
      previous: '',
      'not-interested': '',
    }));
    const shortcuts = await this.shortcuts;
    const { undoable } = this;
    const rendered = `${undecided}/${total}/${undoable?.key ?? ''}`;
    if (this.ctx.isInvalid || rendered === this.rendered) return;
    this.rendered = rendered;
    renderListPill({ undecided, total, shortcuts, undoable, onStep: (direction) => this.step(direction) });
  }

  run(command: OfferCommand): void {
    if (command === 'not-interested') void this.markNotInterested();
    else this.step(command);
  }

  private step(direction: OfferDirection): void {
    if (!this.active) return;
    const cards = undecidedCards();
    const target = direction === 'next' ? this.next(cards) : this.previous(cards);
    if (target) this.goTo(target);
    else if (direction === 'next') markedCards().at(-1)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  private async markNotInterested(): Promise<void> {
    const card = this.active ? this.reference() : null;
    const dismissal = card && takeDismissal(card);
    if (!card || !dismissal) return;
    this.step('next');
    try {
      this.offerUndo(card, dismissal.offer, await dismissal.run());
    } catch (error) {
      console.warn('[DejaApply]', error);
    }
  }

  private offerUndo(card: Element, offer: OfferData, undo: Undo): void {
    clearTimeout(this.undoTimer);
    const undoable: Undoable = {
      key: crypto.randomUUID(),
      offer,
      undo: async () => {
        await undo();
        this.dropUndo(undoable);
        if (card.isConnected) this.goTo(card);
      },
    };
    this.undoable = undoable;
    this.undoTimer = setTimeout(() => this.dropUndo(undoable), UNDO_MS);
    void this.update();
  }

  private dropUndo(undoable: Undoable): void {
    if (this.undoable !== undoable) return;
    clearTimeout(this.undoTimer);
    this.undoable = null;
    void this.update();
  }

  private goTo(card: Element): void {
    const list = listSelectors(this.entry);
    if (!list) return;
    this.current = card;
    this.steppedAt = Date.now();
    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    offerAnchor(card, list)?.focus({ preventScroll: true });
    flashCard(card);
  }

  private reference(): Element | null {
    const { current } = this;
    if (!current?.isConnected) return null;
    return Date.now() - this.steppedAt < SCROLL_MS || isOnScreen(current) ? current : null;
  }

  private next(cards: Element[]): Element | undefined {
    const from = this.reference();
    return from
      ? cards.find((card) => isFollowing(from, card))
      : cards.find((card) => card.getBoundingClientRect().bottom > 0);
  }

  private previous(cards: Element[]): Element | undefined {
    const from = this.reference();
    return from
      ? cards.findLast((card) => isFollowing(card, from))
      : cards.findLast((card) => card.getBoundingClientRect().top < 0);
  }
}
