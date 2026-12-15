import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { errorText } from '@/components/error-text';
import { mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS, findPortal, siteDomain } from '@/lib/config/portals';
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

type OpenPicker = (mode: PickerMode, markerProposal: string | null) => void;

async function findSite() {
  const config = mergePortals(BUILTIN_PORTALS, await loadLocalPortals());
  return { domain: siteDomain(config, location.hostname), entry: findPortal(config, location.hostname) };
}

async function startPage(ctx: ContentScriptContext, openPicker: OpenPicker, refreshPicker: () => void) {
  const [site] = await Promise.all([findSite(), dock.load()]);
  const marker = new ListMarker(ctx, site.entry);
  const applyClicks = new ApplyClicks(ctx, site.entry);
  const pendingPrompt = new PendingPrompt(ctx);
  const markerHint = new AppliedMarkerHint(ctx, site.domain, site.entry, (proposal) => openPicker('marker', proposal));
  const offerPill = new OfferPill(ctx, site.entry, () => openPicker('offer', null));
  const offerNavigator = new OfferNavigator(ctx, site.entry);
  const tabHints = new TabHints();
  const listHealth = new ListHealth(ctx, site.domain, site.entry, () => void showHints());
  const showHints = () =>
    tabHints.show([
      ...(markerHint.current ? (['marker'] as const) : []),
      ...(listHealth.stoppedWorking ? (['list'] as const) : []),
    ]);
  const watcher = new PageWatcher(ctx, async (force) => {
    refreshPicker();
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
  return { watcher, markerHint, offerPill, offerNavigator };
}

export default defineContentScript({
  registration: 'runtime',
  runAt: 'document_idle',
  main(ctx) {
    let picker: SitePicker | null = null;
    const openPicker: OpenPicker = (mode, markerProposal) => {
      picker?.close();
      const opened = new SitePicker(
        () => {
          if (picker === opened) picker = null;
          void page.then((started) => started?.watcher.refresh());
        },
        mode,
        markerProposal,
      );
      picker = opened;
      void opened.open();
    };
    const page = startPage(ctx, openPicker, () => picker?.refresh()).catch((error: unknown) => {
      console.warn('[DejaApply]', error);
      return null;
    });

    ctx.onInvalidated(
      handleTabRequests(errorText, {
        openPicker: async ({ mode }) => openPicker(mode, (await page)?.markerHint.current ?? null),
        pageHints: async () => {
          const started = await page;
          return { marker: !!started?.markerHint.current, offerSetup: started?.offerPill.setupNeeded ?? null };
        },
        offerCommand: async ({ command }) => (await page)?.offerNavigator.run(command),
        ping: async () => undefined,
      }),
    );
    ctx.onInvalidated(() => picker?.close());
  },
});
