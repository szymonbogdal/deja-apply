<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { errorText } from '@/components/error-text';
import { enablePortals, mergePortals, type LocalPortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS } from '@/lib/config/portals';
import { t } from '@/platform/i18n';
import {
  hasAllSitesAccess,
  requestAllSitesAccess,
  requestHostAccess,
  revokeAllSitesAccess,
  watchHostAccess,
} from '@/platform/permissions';
import { saveLocalPortals } from '@/platform/storage';
import { MessageText } from '../ui/message-text';

const props = defineProps<{ portals: LocalPortals }>();

const granted = ref<boolean | null>(null);
const error = ref('');

async function refresh() {
  granted.value = await hasAllSitesAccess();
}

async function change(wanted: boolean) {
  error.value = '';
  try {
    if (wanted) {
      if (await requestAllSitesAccess())
        await saveLocalPortals(enablePortals(props.portals, Object.keys(props.portals)));
    } else {
      const domains = Object.keys(mergePortals(BUILTIN_PORTALS, props.portals));
      await revokeAllSitesAccess();
      if (domains.length > 0) await requestHostAccess(domains);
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
    <p><MessageText message="allSitesOn" /></p>
    <button class="btn quiet" type="button" @click="change(false)">{{ t('turnOff') }}</button>
    <p v-if="error" class="err">{{ error }}</p>
  </section>
  <section v-else-if="granted === false" class="access">
    <p><MessageText message="allSitesOff" /></p>
    <button class="btn primary" type="button" @click="change(true)">{{ t('enableAllSites') }}</button>
    <p class="meta">{{ t('sendsNothing') }}</p>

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
