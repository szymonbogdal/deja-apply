import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import type { PortalEntry } from '@/lib/config/portals';
import { looksLikeOfferPage } from '@/lib/detect/offer-page';
import { extractPageOffer } from '@/lib/extract/offer';
import type { OfferData } from '@/lib/matching/types';
import { sendToBackground, type OfferSetup } from '@/platform/messages';
import { offerActions } from '../offer-actions';
import { removePill, renderPill } from './render';

export class OfferPill {
  private lastCheck = '';
  private offer: OfferData | null = null;
  private unread = false;

  constructor(
    private ctx: ContentScriptContext,
    private entry: PortalEntry | null,
    private onSetUp: () => void,
  ) {
    ctx.onInvalidated(removePill);
  }

  get setupNeeded(): OfferSetup | null {
    if (this.unread) return 'unread';
    return this.offer && !this.entry?.offer?.apply ? 'apply' : null;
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
    this.offer = offer;
    this.unread = !offer && !result && looksLikeOfferPage(document, this.entry, location.href);
    renderPill({
      result,
      offer,
      actions:
        offer || result
          ? offerActions({ company: offer?.company ?? '', title: offer?.title ?? '', url: location.href })
          : null,
      onSetUp: this.unread ? this.onSetUp : undefined,
    });
  }
}
