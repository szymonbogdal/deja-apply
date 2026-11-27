import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { listSelectors, type PortalEntry } from '@/lib/config/portals';
import { proposeAppliedMarker } from '@/lib/detect/marker';
import { findCards } from '@/lib/extract/cards';
import type { Settings } from '@/lib/settings/settings';
import { isMarkerDismissed } from '@/platform/storage';
import type { ActionIcon } from '../action-icon';
import { removeMarkerNotice, renderMarkerNotice } from './render';

export class AppliedMarkerHint {
  private proposal: string | null = null;
  private closedFor: string | null = null;

  constructor(
    ctx: ContentScriptContext,
    private domain: string,
    private entry: PortalEntry | null,
    private settings: Settings,
    private icon: ActionIcon,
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

  updateSettings(settings: Settings): void {
    this.settings = settings;
  }

  async check(): Promise<void> {
    const proposal = await this.find();
    this.proposal = proposal;
    await this.icon.showHints(proposal ? 1 : 0);
    if (!proposal || proposal === this.closedFor) return removeMarkerNotice();
    renderMarkerNotice({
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
    const entry = listSelectors(this.entry);
    if (!entry || entry.applied || !this.settings.autoImportPortalMarker) return null;
    const proposal = proposeAppliedMarker(findCards(document, entry, location.href), entry);
    return proposal && !(await isMarkerDismissed(this.domain, proposal)) ? proposal : null;
  }
}
