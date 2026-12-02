import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { listSelectors, type PortalEntry } from '@/lib/config/portals';
import { proposeAppliedMarker } from '@/lib/detect/marker';
import { findCards } from '@/lib/extract/cards';
import { sendToBackground } from '@/platform/messages';
import { isMarkerDismissed } from '@/platform/storage';
import { removeMarkerNotice, renderMarkerNotice } from './render';

export class AppliedMarkerHint {
  private proposal: string | null = null;
  private closedFor: string | null = null;
  private shownHints: number | null = null;

  constructor(
    ctx: ContentScriptContext,
    private domain: string,
    private entry: PortalEntry | null,
    private onCheck: (proposal: string) => void,
  ) {
    ctx.onInvalidated(removeMarkerNotice);
  }

  get current(): string | null {
    return this.proposal;
  }

  updateEntry(domain: string, entry: PortalEntry | null): void {
    this.domain = domain;
    this.entry = entry;
  }

  async check(): Promise<void> {
    const proposal = await this.find();
    this.proposal = proposal;
    await this.showHints(proposal ? 1 : 0);
    if (!proposal || proposal === this.closedFor) return removeMarkerNotice();
    renderMarkerNotice(proposal, {
      onCheck: () => {
        removeMarkerNotice();
        this.onCheck(this.proposal ?? proposal);
      },
      onClose: () => {
        this.closedFor = this.proposal;
        removeMarkerNotice();
      },
    });
  }

  // Sent on the first check too: the icon may still count the hints of the page this tab showed before.
  private async showHints(hints: number): Promise<void> {
    if (hints === this.shownHints) return;
    this.shownHints = hints;
    await sendToBackground({ type: 'showHints', hints });
  }

  private async find(): Promise<string | null> {
    const entry = listSelectors(this.entry);
    if (!entry || entry.applied) return null;
    const proposal = proposeAppliedMarker(findCards(document, entry, location.href), entry);
    return proposal && !(await isMarkerDismissed(this.domain, proposal)) ? proposal : null;
  }
}
