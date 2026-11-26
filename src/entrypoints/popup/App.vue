<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { browser } from 'wxt/browser';
import { mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS, coveredByBuiltIn, findPortal, siteDomain } from '@/lib/config/portals';
import { isPortalDomain } from '@/lib/config/validate';
import { injectContentScript } from '@/platform/content-scripts';
import { sendToTab } from '@/platform/messages';
import { requestHostAccess } from '@/platform/permissions';
import { loadLocalPortals } from '@/platform/storage';

interface Site {
  tabId: number;
  domain: string;
  known: boolean;
}

const site = ref<Site | null>(null);
const busy = ref(false);
const error = ref('');

onMounted(async () => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined || !tab.url) return;
  const url = new URL(tab.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  const config = mergePortals(BUILTIN_PORTALS, await loadLocalPortals());
  const domain = siteDomain(config, url.hostname);
  if (isPortalDomain(domain)) site.value = { tabId: tab.id, domain, known: !!findPortal(config, url.hostname) };
});

async function openPicker(tabId: number) {
  try {
    await sendToTab(tabId, { type: 'openPicker' });
  } catch {
    await injectContentScript(tabId);
    await sendToTab(tabId, { type: 'openPicker' });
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
    <button :class="{ primary: site?.known ?? true }" type="button" @click="openApplications">Your applications</button>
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
</style>
