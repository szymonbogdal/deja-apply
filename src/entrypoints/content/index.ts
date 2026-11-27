import { defineContentScript } from 'wxt/utils/define-content-script';
import { mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS, findPortal, matchPatterns } from '@/lib/config/portals';
import { handleTabRequests } from '@/platform/messages';
import { loadLocalPortals, loadSettings, watchStorage } from '@/platform/storage';
import { ActionIcon } from './action-icon';
import { ListMarker } from './marks/list-marker';
import { PageWatcher } from './page-watcher';
import { SitePicker } from './picker/wizard';
import { OfferPill } from './pill/offer-pill';

export default defineContentScript({
  matches: matchPatterns(Object.keys(BUILTIN_PORTALS)),
  runAt: 'document_idle',
  async main(ctx) {
    let picker: SitePicker | null = null;
    ctx.onInvalidated(
      handleTabRequests({
        openPicker: async () => {
          picker?.close();
          const opened = new SitePicker(() => {
            if (picker === opened) picker = null;
          });
          picker = opened;
          void opened.open();
        },
      }),
    );
    ctx.onInvalidated(() => picker?.close());
    const findEntry = async () =>
      findPortal(mergePortals(BUILTIN_PORTALS, await loadLocalPortals()), location.hostname);
    const entry = await findEntry();
    const marker = new ListMarker(ctx, entry, await loadSettings());
    const pill = new OfferPill(ctx, entry, new ActionIcon());
    const watcher = new PageWatcher(ctx, async (force) => {
      await marker.scan(force);
      await pill.check(force);
    });
    ctx.onInvalidated(
      watchStorage({
        onSettingsChange: () =>
          void loadSettings().then((settings) => {
            marker.updateSettings(settings);
            watcher.refresh();
          }),
        onDataChange: () => watcher.refresh(),
        onPortalsChange: () =>
          void findEntry().then((entry) => {
            marker.updateEntry(entry);
            pill.updateEntry(entry);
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
