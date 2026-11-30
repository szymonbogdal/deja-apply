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
import { errorText } from './flash';

const granted = ref<boolean | null>(null);
const error = ref('');
let customDomains: string[] = [];

async function refresh() {
  granted.value = await hasAllSitesAccess();
  const portals = await loadLocalPortals();
  customDomains = Object.keys(portals).filter((domain) => !isDisabled(portals[domain]!) && !coveredByBuiltIn(domain));
}

async function revoke() {
  await revokeAllSitesAccess();
  if (customDomains.length > 0) await requestHostAccess(customDomains);
}

async function toggle(event: Event) {
  const wanted = (event.target as HTMLInputElement).checked;
  error.value = '';
  try {
    if (wanted) await requestAllSitesAccess();
    else await revoke();
  } catch (e) {
    error.value = errorText(e);
  }
  await refresh();
}

onMounted(refresh);
onUnmounted(watchHostAccess(() => void refresh()));
</script>

<template>
  <section class="box">
    <label class="check">
      <input type="checkbox" :checked="granted === true" :disabled="granted === null" @change="toggle" />
      <strong>Enable on all sites</strong>
    </label>
    <p class="small muted">
      After you click “Apply” on a job board, the application form often opens on the employer’s own site. With access
      to all sites, DejaApply asks you there whether you applied, but only in the tabs opened from the offer. Without
      it, DejaApply asks on the job boards it knows, and the number on its icon reminds you everywhere else. New job
      boards you add then need no further permission. Turning it off keeps the job boards you added: Chrome asks you to
      confirm them.
    </p>
    <p class="small muted">DejaApply sends nothing anywhere: your applications stay in this browser.</p>
    <p v-if="error" class="err small">{{ error }}</p>
  </section>
</template>

<style scoped>
p {
  margin: 4px 0 0;
}

label.check {
  margin: 0;
}
</style>
