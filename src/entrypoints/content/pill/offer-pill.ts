import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import type { PortalEntry } from '@/lib/config/portals';
import { looksLikeOfferPage } from '@/lib/detect/offer-page';
import { extractPageOffer } from '@/lib/extract/offer';
import type { MatchResult, OfferData, Status } from '@/lib/matching/types';
import { sendToBackground } from '@/platform/messages';
import { isPillCollapsed, setPillCollapsed } from '@/platform/storage';
import type { ActionIcon } from '../action-icon';
import { removePill, renderPill } from './render';

export class OfferPill {
  private lastCheck = '';
  private offer: OfferData | null = null;
  private result: MatchResult | null = null;
  private collapsed: Promise<boolean> = isPillCollapsed(location.hostname);
  private saved: { id: string; url: string } | null = null;
  private unread = false;

  constructor(
    private ctx: ContentScriptContext,
    private entry: PortalEntry | null,
    private icon: ActionIcon,
    private onSetUp: () => void,
  ) {
    ctx.onInvalidated(removePill);
  }

  get needsSetup(): boolean {
    return this.unread;
  }

  updateEntry(entry: PortalEntry | null): void {
    this.entry = entry;
  }

  async check(force: boolean): Promise<void> {
    if (!this.entry) {
      this.lastCheck = '';
      this.unread = false;
      removePill();
      return;
    }
    const offer = extractPageOffer(document, this.entry);
    const check = [location.href, offer?.company, offer?.title].join('\u0001');
    if (!force && check === this.lastCheck) return;
    this.lastCheck = check;
    const [result = null] = await sendToBackground({
      type: 'matchOffers',
      offers: [{ company: offer?.company ?? '', title: offer?.title ?? '', url: location.href }],
    });
    if (this.ctx.isInvalid) return;
    await this.icon.showMatch(result);
    this.offer = offer;
    this.result = result;
    this.unread = !offer && !result && looksLikeOfferPage(document, this.entry, location.href);
    await this.render();
  }

  private async render(): Promise<void> {
    const { offer, result, saved } = this;
    const undoable = saved && saved.url === location.href && result?.best.id === saved.id ? saved : null;
    renderPill({
      result,
      collapsed: await this.collapsed,
      onSave: offer ? () => this.save({ ...offer, url: location.href }, 'applied') : undefined,
      onNotInterested: offer ? () => this.save({ ...offer, url: location.href }, 'not-interested') : undefined,
      onUndo: undoable ? () => this.undo(undoable.id) : undefined,
      onSetUp: this.unread ? this.onSetUp : undefined,
      onCollapse: (collapsed) => {
        this.collapsed = Promise.resolve(collapsed);
        void setPillCollapsed(location.hostname, collapsed);
        void this.render();
      },
    });
  }

  private async save(offer: OfferData, status: Status): Promise<void> {
    const id = await sendToBackground({ type: 'saveOffer', offer, status });
    this.saved = { id, url: location.href };
  }

  private async undo(id: string): Promise<void> {
    await sendToBackground({ type: 'deleteApplication', id });
    this.saved = null;
  }
}
