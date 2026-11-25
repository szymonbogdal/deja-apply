import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import type { PortalEntry } from '@/lib/config/portals';
import { extractPageOffer } from '@/lib/extract/offer';
import type { MatchResult, OfferData } from '@/lib/matching/types';
import { sendToBackground } from '@/platform/messages';
import { isPillCollapsed, setPillCollapsed } from '@/platform/storage';
import { removePill, renderPill } from './render';

export class OfferPill {
  private lastCheck = '';
  private offer: OfferData | null = null;
  private result: MatchResult | null = null;
  private collapsed: Promise<boolean> = isPillCollapsed(location.hostname);

  constructor(
    private ctx: ContentScriptContext,
    private entry: PortalEntry | null,
  ) {
    ctx.onInvalidated(removePill);
  }

  async check(force: boolean): Promise<void> {
    const offer = extractPageOffer(document, this.entry);
    const check = [location.href, offer?.company, offer?.title].join('\u0001');
    if (!force && check === this.lastCheck) return;
    this.lastCheck = check;
    const result = await sendToBackground({
      type: 'checkPage',
      offer: { company: offer?.company ?? '', title: offer?.title ?? '', url: location.href },
    });
    if (this.ctx.isInvalid) return;
    this.offer = offer;
    this.result = result;
    await this.render();
  }

  private async render(): Promise<void> {
    const offer = this.offer;
    renderPill({
      result: this.result,
      collapsed: await this.collapsed,
      onSave: offer
        ? () => sendToBackground({ type: 'saveOffer', offer: { ...offer, url: location.href } })
        : undefined,
      onCollapse: (collapsed) => {
        this.collapsed = Promise.resolve(collapsed);
        void setPillCollapsed(location.hostname, collapsed);
        void this.render();
      },
    });
  }
}
