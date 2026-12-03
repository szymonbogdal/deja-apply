<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { isDisabled } from '@/lib/config/layers';
import { coveredByBuiltIn } from '@/lib/config/portals';
import {
  hasAllSitesAccess,
  requestAllSitesAccess,
  requestHostAccess,
  revokeAllSitesAccess,
  watchHostAccess,
} from '@/platform/permissions';
import { loadLocalPortals } from '@/platform/storage';
import { errorText } from '../toast';

const granted = ref<boolean | null>(null);
const error = ref('');
let customDomains: string[] = [];

async function refresh() {
  granted.value = await hasAllSitesAccess();
  const portals = await loadLocalPortals();
  customDomains = Object.keys(portals).filter((domain) => !isDisabled(portals[domain]!) && !coveredByBuiltIn(domain));
}

async function change(wanted: boolean) {
  error.value = '';
  try {
    if (wanted) await requestAllSitesAccess();
    else {
      await revokeAllSitesAccess();
      if (customDomains.length > 0) await requestHostAccess(customDomains);
    }
  } catch (e) {
    error.value = errorText(e);
  }
  await refresh();
}

onMounted(refresh);
onUnmounted(watchHostAccess(() => void refresh()));
</script>

<template>
  <section v-if="granted" class="access on">
    <p>
      <b>DejaApply works on all sites.</b> On a job board that is not listed, open the DejaApply menu and set up what to
      read there. After you click “Apply”, it also asks whether you applied on the employer’s own site.
    </p>
    <button class="btn quiet" type="button" @click="change(false)">Turn off</button>
    <p v-if="error" class="err">{{ error }}</p>
  </section>
  <section v-else-if="granted === false" class="access">
    <p>
      <b>Enable DejaApply on all sites.</b> After you click “Apply” on a job board, the application form often opens on
      the employer’s own site. With access to all sites, DejaApply asks you there whether you applied, but only in tabs
      opened from the offer, and new job boards need no further permission. Without it, it asks on the job boards it
      knows, and the number on its icon reminds you everywhere else.
    </p>
    <button class="btn primary" type="button" @click="change(true)">Enable on all sites</button>
    <p class="meta">DejaApply sends nothing anywhere: your applications stay in this browser.</p>
    <p v-if="error" class="err">{{ error }}</p>
  </section>
</template>

<style scoped>
.access {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--line));
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--accent) 6%, var(--surface));
}

.access.on {
  border-color: var(--line);
  background: var(--surface);
}

p {
  flex: 1 1 320px;
  margin: 0;
}

p.meta,
p.err {
  flex-basis: 100%;
}
</style>
