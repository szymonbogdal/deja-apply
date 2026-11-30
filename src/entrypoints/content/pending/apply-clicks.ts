import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import type { PortalEntry } from '@/lib/config/portals';
import { extractPageOffer } from '@/lib/extract/offer';
import { sendToBackground } from '@/platform/messages';

/** Reads the offer in the capture phase, before the page's own handler leaves it for the application form. */
export class ApplyClicks {
  constructor(
    ctx: ContentScriptContext,
    private entry: PortalEntry | null,
  ) {
    ctx.addEventListener(document, 'click', this.onClick, { capture: true });
    ctx.addEventListener(document, 'auxclick', this.onClick, { capture: true });
  }

  updateEntry(entry: PortalEntry | null): void {
    this.entry = entry;
  }

  private onClick = (event: MouseEvent) => {
    const selector = this.entry?.offer?.apply;
    if (!selector) return;
    // The path, not the target: a button inside the page's own shadow root retargets the event to its host.
    if (!event.composedPath().some((node) => node instanceof Element && node.matches(selector))) return;
    const offer = extractPageOffer(document, this.entry);
    if (!offer) return;
    sendToBackground({ type: 'trackApply', offer: { ...offer, url: location.href } }).catch((error: unknown) =>
      console.warn('[DejaApply]', error),
    );
  };
}
