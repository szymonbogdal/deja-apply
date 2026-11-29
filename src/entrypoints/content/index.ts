import { defineContentScript } from 'wxt/utils/define-content-script';
import { mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS, findPortal, matchPatterns, siteDomain } from '@/lib/config/portals';
import { handleTabRequests, type PickerMode } from '@/platform/messages';
import { loadLocalPortals, loadSettings, watchStorage } from '@/platform/storage';
import { ActionIcon } from './action-icon';
import { AppliedMarkerHint } from './hint/applied-hint';
import { ListMarker } from './marks/list-marker';
import { PageWatcher } from './page-watcher';
import { SitePicker } from './picker/wizard';
import { OfferPill } from './pill/offer-pill';

async function findSite() {
  const config = mergePortals(BUILTIN_PORTALS, await loadLocalPortals());
  return { domain: siteDomain(config, location.hostname), entry: findPortal(config, location.hostname) };
}

export default defineContentScript({
  matches: matchPatterns(Object.keys(BUILTIN_PORTALS)),
  runAt: 'document_idle',
  async main(ctx) {
    let picker: SitePicker | null = null;
    let hint: AppliedMarkerHint | null = null;
    let pill: OfferPill | null = null;
    const proposal = () => hint?.current ?? null;
    const openPicker = (mode: PickerMode, markerProposal = proposal()) => {
      picker?.close();
      const opened = new SitePicker(
        () => {
          if (picker === opened) picker = null;
          watcher.refresh();
        },
        mode,
        markerProposal,
      );
      picker = opened;
      void opened.open();
    };

    ctx.onInvalidated(
      handleTabRequests({
        openPicker: async ({ mode }) => openPicker(mode),
        pageHints: async () => ({ marker: proposal() !== null, offerSetup: pill?.needsSetup ?? false }),
      }),
    );
    ctx.onInvalidated(() => picker?.close());
    const site = await findSite();
    const settings = await loadSettings();
    const icon = new ActionIcon();
    const marker = new ListMarker(ctx, site.entry, settings);
    const markerHint = new AppliedMarkerHint(ctx, site.domain, site.entry, settings, icon, (proposal) =>
      openPicker('marker', proposal),
    );
    hint = markerHint;
    const offerPill = new OfferPill(ctx, site.entry, icon, () => openPicker('offer'));
    pill = offerPill;
    const watcher = new PageWatcher(ctx, async (force) => {
      await marker.scan(force);
      await markerHint.check();
      await offerPill.check(force);
    });
    ctx.onInvalidated(
      watchStorage({
        onSettingsChange: () =>
          void loadSettings().then((settings) => {
            marker.updateSettings(settings);
            markerHint.updateSettings(settings);
            watcher.refresh();
          }),
        onDataChange: () => watcher.refresh(),
        onPortalsChange: () =>
          void findSite().then(({ domain, entry }) => {
            marker.updateEntry(entry);
            markerHint.updateEntry(domain, entry);
            offerPill.updateEntry(entry);
            watcher.refresh();
          }),
      }),
    );
    // Back/Forward cache keeps this script running, but the data may have changed meanwhile.
    ctx.addEventListener(window, 'pageshow', (event) => {
      if (event.persisted) watcher.refresh();
    });
    watcher.start();
  },
});
