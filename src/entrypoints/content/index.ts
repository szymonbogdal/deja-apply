import { defineContentScript } from 'wxt/utils/define-content-script';
import { mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS, findPortal, matchPatterns, siteDomain } from '@/lib/config/portals';
import { handleTabRequests, type PickerMode } from '@/platform/messages';
import { loadLocalPortals, watchStorage } from '@/platform/storage';
import { AppliedMarkerHint } from './hint/applied-hint';
import { ListHealth } from './marks/list-health';
import { ListMarker } from './marks/list-marker';
import { OfferNavigator } from './navigator/offer-navigator';
import { dock } from './own-ui';
import { PageWatcher } from './page-watcher';
import { ApplyClicks } from './pending/apply-clicks';
import { PendingPrompt } from './pending/pending-prompt';
import { SitePicker } from './picker/wizard';
import { OfferPill } from './pill/offer-pill';
import { TabHints } from './tab-hints';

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
    let listNavigator: OfferNavigator | null = null;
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
        pageHints: async () => ({ marker: proposal() !== null, offerSetup: pill?.setupNeeded ?? null }),
        navigateOffers: async ({ direction }) => listNavigator?.step(direction),
        ping: async () => undefined,
      }),
    );
    ctx.onInvalidated(() => picker?.close());
    const [site] = await Promise.all([findSite(), dock.load()]);
    const marker = new ListMarker(ctx, site.entry);
    const applyClicks = new ApplyClicks(ctx, site.entry);
    const pendingPrompt = new PendingPrompt(ctx);
    const markerHint = new AppliedMarkerHint(ctx, site.domain, site.entry, (proposal) =>
      openPicker('marker', proposal),
    );
    hint = markerHint;
    const offerPill = new OfferPill(ctx, site.entry, () => openPicker('offer'));
    pill = offerPill;
    const offerNavigator = new OfferNavigator(ctx, site.entry);
    listNavigator = offerNavigator;
    const tabHints = new TabHints();
    const showHints = () =>
      tabHints.show([
        ...(markerHint.current ? (['marker'] as const) : []),
        ...(listHealth.stoppedWorking ? (['list'] as const) : []),
      ]);
    const listHealth = new ListHealth(ctx, site.domain, site.entry, () => void showHints());
    const watcher = new PageWatcher(ctx, async (force) => {
      await marker.scan(force);
      await offerNavigator.update();
      await markerHint.check();
      await listHealth.check();
      await showHints();
      await offerPill.check(force);
    });
    ctx.onInvalidated(
      watchStorage({
        onDataChange: () => watcher.refresh(),
        onPortalsChange: () =>
          void findSite().then(({ domain, entry }) => {
            marker.updateEntry(entry);
            applyClicks.updateEntry(entry);
            markerHint.updateEntry(domain, entry);
            listHealth.updateEntry(domain, entry);
            offerPill.updateEntry(entry);
            offerNavigator.updateEntry(entry);
            watcher.refresh();
          }),
      }),
    );
    // Back/Forward cache keeps this script running, but the data may have changed meanwhile.
    ctx.addEventListener(window, 'pageshow', (event) => {
      if (event.persisted) {
        watcher.refresh();
        pendingPrompt.refresh();
      }
    });
    watcher.start();
    pendingPrompt.refresh();
  },
});
