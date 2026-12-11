import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { listSelectors, type ListSelectors, type PortalEntry } from '@/lib/config/portals';
import { proposeAppliedMarker } from '@/lib/detect/marker';
import { findCards } from '@/lib/extract/cards';
import { isMarkerDismissed } from '@/platform/storage';
import { removeMarkerNotice, renderMarkerNotice } from './render';

export async function markerProposal(domain: string, list: ListSelectors, cards: Element[]): Promise<string | null> {
  if (list.applied) return null;
  const proposal = proposeAppliedMarker(cards, list);
  return proposal && !(await isMarkerDismissed(domain, proposal)) ? proposal : null;
}

export class AppliedMarkerHint {
  private proposal: string | null = null;
  private closedFor: string | null = null;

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

  private async find(): Promise<string | null> {
    const list = listSelectors(this.entry);
    return list && markerProposal(this.domain, list, findCards(document, list, location.href));
  }
}
