import { defineContentScript } from 'wxt/utils/define-content-script';
import { BUILTIN_PORTALS, findPortal, matchPatterns } from '@/lib/config/portals';
import { loadSettings, watchStorage } from '@/platform/storage';
import { ListMarker } from './marks/list-marker';

export default defineContentScript({
  matches: matchPatterns(BUILTIN_PORTALS),
  runAt: 'document_idle',
  async main(ctx) {
    const entry = findPortal(BUILTIN_PORTALS, location.hostname);
    if (!entry) return;
    const marker = new ListMarker(ctx, entry, await loadSettings());
    ctx.onInvalidated(
      watchStorage({
        onSettingsChange: () => void loadSettings().then((settings) => marker.updateSettings(settings)),
        onDataChange: () => marker.refresh(),
      }),
    );
    // Back/Forward cache keeps this script running, but the data may have changed meanwhile.
    ctx.addEventListener(window, 'pageshow', (event) => {
      if (event.persisted) marker.refresh();
    });
    marker.start();
  },
});
