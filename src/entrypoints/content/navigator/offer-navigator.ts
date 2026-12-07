import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { listSelectors, type PortalEntry } from '@/lib/config/portals';
import { looksLikeOfferPage } from '@/lib/detect/offer-page';
import { offerAnchor } from '@/lib/extract/cards';
import { sendToBackground, type OfferDirection } from '@/platform/messages';
import { flashCard, markedCards, undecidedCards } from '../marks/render';
import { removeListPill, renderListPill } from './render';

const SCROLL_MS = 1000;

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
  private shortcuts: Promise<Record<OfferDirection, string>> | null = null;

  constructor(
    private ctx: ContentScriptContext,
    private entry: PortalEntry | null,
  ) {
    ctx.onInvalidated(removeListPill);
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
    this.shortcuts ??= sendToBackground({ type: 'offerShortcuts' }).catch(() => ({ next: '', previous: '' }));
    const shortcuts = await this.shortcuts;
    const rendered = `${undecided}/${total}`;
    if (this.ctx.isInvalid || rendered === this.rendered) return;
    this.rendered = rendered;
    renderListPill({ undecided, total, shortcuts, onStep: (direction) => this.step(direction) });
  }

  step(direction: OfferDirection): void {
    const list = listSelectors(this.entry);
    if (!this.active || !list) return;
    const cards = undecidedCards();
    const target = direction === 'next' ? this.next(cards) : this.previous(cards);
    if (target) {
      this.current = target;
      this.steppedAt = Date.now();
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      // Enter then opens the offer the way the site handles a click on it, Cmd/Ctrl+Enter in a new tab.
      offerAnchor(target, list)?.focus({ preventScroll: true });
      flashCard(target);
    } else if (direction === 'next') {
      markedCards().at(-1)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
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
