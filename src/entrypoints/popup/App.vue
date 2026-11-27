<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { browser } from 'wxt/browser';
import { mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS, coveredByBuiltIn, findPortal, listSelectors, siteDomain } from '@/lib/config/portals';
import { isPortalDomain } from '@/lib/config/validate';
import { injectContentScript } from '@/platform/content-scripts';
import { sendToTab } from '@/platform/messages';
import { requestHostAccess } from '@/platform/permissions';
import { loadLocalPortals, loadSettings } from '@/platform/storage';

interface Site {
  tabId: number;
  domain: string;
  known: boolean;
  markerMissing: boolean;
}

const site = ref<Site | null>(null);
const busy = ref(false);
const error = ref('');
const markerProposed = ref(false);

onMounted(async () => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined || !tab.url) return;
  const url = new URL(tab.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  const config = mergePortals(BUILTIN_PORTALS, await loadLocalPortals());
  const domain = siteDomain(config, url.hostname);
  if (!isPortalDomain(domain)) return;
  const entry = findPortal(config, url.hostname);
  const list = listSelectors(entry);
  const markerMissing = !!list && !list.applied && (await loadSettings()).autoImportPortalMarker;
  site.value = { tabId: tab.id, domain, known: !!entry, markerMissing };
  if (markerMissing) {
    markerProposed.value = await sendToTab(tab.id, { type: 'hasMarkerProposal' }).catch(() => false);
  }
});

async function openPicker(tabId: number, appliedOnly = false) {
  try {
    await sendToTab(tabId, { type: 'openPicker', appliedOnly });
  } catch {
    await injectContentScript(tabId);
    await sendToTab(tabId, { type: 'openPicker', appliedOnly });
  }
}

async function pickMarker({ tabId }: Site) {
  error.value = '';
  try {
    await openPicker(tabId, true);
    window.close();
  } catch (e) {
    error.value = `Could not start on this page: ${e instanceof Error ? e.message : String(e)}`;
  }
}

async function setUpSite({ tabId, domain }: Site) {
  const granted = coveredByBuiltIn(domain) ? Promise.resolve(true) : requestHostAccess([domain]);
  busy.value = true;
  error.value = '';
  try {
    if (!(await granted)) {
      error.value = `Without access to ${domain}, DejaApply cannot mark offers there.`;
      return;
    }
    await openPicker(tabId);
    window.close();
  } catch (e) {
    error.value = `Could not start on this page: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    busy.value = false;
  }
}

async function openApplications() {
  await browser.runtime.openOptionsPage();
  window.close();
}
</script>

<template>
  <main class="popup">
    <h1>DejaApply</h1>
    <section v-if="site" class="site">
      <p class="small">
        <strong>{{ site.domain }}</strong>
        <span class="muted">{{ site.known ? ': offers are marked here.' : ' is not set up yet.' }}</span>
      </p>
      <button :class="{ primary: !site.known }" type="button" :disabled="busy" @click="setUpSite(site)">
        {{ site.known ? 'Set up this site again' : 'Add this site' }}
      </button>
      <p v-if="error" class="err small">{{ error }}</p>
    </section>
    <section v-if="site?.markerMissing" class="site">
      <p class="small">
        <span v-if="markerProposed" class="count">1</span>
        {{
          markerProposed
            ? 'DejaApply found what looks like the “Applied” marker of this site.'
            : 'The “Applied” marker of this site is not set up. Once you apply to an offer here, pick it, and DejaApply saves such offers on its own.'
        }}
      </p>
      <button :class="{ primary: markerProposed }" type="button" :disabled="busy" @click="pickMarker(site)">
        {{ markerProposed ? 'Check the marker' : 'Pick the marker' }}
      </button>
    </section>
    <button :class="{ primary: (site?.known ?? true) && !markerProposed }" type="button" @click="openApplications">
      Your applications
    </button>
  </main>
</template>

<style scoped>
.popup {
  display: grid;
  gap: 10px;
  width: 280px;
  padding: 12px 16px 16px;
}

h1 {
  margin: 0;
  font-size: 16px;
}

.site {
  display: grid;
  gap: 6px;
}

.site p {
  margin: 0;
}

.count {
  display: inline-grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  margin-right: 4px;
  border-radius: 9px;
  background: #ea580c;
  color: #fff;
  font-weight: 700;
}
</style>
