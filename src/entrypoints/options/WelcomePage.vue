<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { browser, type Browser } from 'wxt/browser';
import { enablePortals, isDisabled, type LocalPortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS } from '@/lib/config/portals';
import { t } from '@/platform/i18n';
import { requestHostAccess } from '@/platform/permissions';
import { saveLocalPortals } from '@/platform/storage';
import AllSitesAccess from './sites/AllSitesAccess.vue';
import { portalFeatures } from './sites/features';
import { useSiteAccess } from './sites/site-access';
import { run } from './toast';

const props = defineProps<{ portals: LocalPortals }>();

const pinned = ref<boolean | null>(null);

const onSettingsChange = (change: Browser.action.UserSettingsChange) => {
  if (change.isOnToolbar !== undefined) pinned.value = change.isOnToolbar;
};

onMounted(async () => {
  pinned.value = (await browser.action.getUserSettings()).isOnToolbar;
  browser.action.onUserSettingsChanged.addListener(onSettingsChange);
});
onUnmounted(() => browser.action.onUserSettingsChanged.removeListener(onSettingsChange));

const domains = Object.keys(BUILTIN_PORTALS).sort();
const { access } = useSiteAccess(() => domains);
const selected = ref<string[]>([]);
const declined = ref(false);

function isOn(domain: string) {
  const own = props.portals[domain];
  return access.value[domain] === true && !(own && isDisabled(own));
}

const choices = computed(() =>
  domains.map((domain) => {
    const { lists, pages } = portalFeatures(BUILTIN_PORTALS[domain]!);
    const features = [...(lists ? [t('checkLists')] : []), ...(pages ? [t('checkOffers')] : [])];
    return { domain, features: features.join(' · '), on: isOn(domain) };
  }),
);

function choose(domain: string, chosen: boolean) {
  selected.value = chosen ? [...selected.value, domain] : selected.value.filter((other) => other !== domain);
}

function turnOnSelected() {
  const chosen = selected.value;
  const granted = requestHostAccess(chosen);
  declined.value = false;
  void run(async () => {
    if (!(await granted)) {
      declined.value = true;
      return;
    }
    await saveLocalPortals(enablePortals(props.portals, chosen));
    selected.value = [];
  });
}
</script>

<template>
  <section class="welcome">
    <h1>{{ t('welcomeTitle') }}</h1>
    <p>{{ t('welcomeIntro') }}</p>
    <div v-if="pinned === false" class="card">
      <b>{{ t('welcomePin') }}</b>
      <p class="muted">{{ t('welcomePinHint') }}</p>
    </div>
    <p v-else-if="pinned" class="ok">{{ t('welcomePinned') }}</p>
    <div class="card">
      <b>{{ t('welcomePortals') }}</b>
      <p class="muted">{{ t('welcomePortalsHint') }}</p>
      <ul class="portals">
        <li v-for="portal in choices" :key="portal.domain">
          <label>
            <input
              type="checkbox"
              :checked="portal.on || selected.includes(portal.domain)"
              :disabled="portal.on"
              @change="choose(portal.domain, ($event.target as HTMLInputElement).checked)"
            />
            <b>{{ portal.domain }}</b>
            <span class="muted">{{ portal.features }}</span>
            <span v-if="portal.on" class="tag">{{ t('portalOn') }}</span>
          </label>
        </li>
      </ul>
      <p>
        <button class="btn primary" type="button" :disabled="selected.length === 0" @click="turnOnSelected">
          {{ t('turnOnSelected') }}
        </button>
      </p>
      <p v-if="declined" class="err">{{ t('welcomeNoAccess') }}</p>
    </div>
    <AllSitesAccess :portals="portals" />
    <p>
      <a class="btn primary" href="#applications">{{ t('welcomeGo') }}</a>
    </p>
  </section>
</template>

<style scoped>
.welcome {
  display: grid;
  gap: 14px;
  max-width: 680px;
}

h1 {
  margin: 0;
  font-size: 20px;
}

p {
  margin: 0;
}

.card {
  display: grid;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

.portals {
  display: grid;
  gap: 2px;
  margin: 6px 0;
  padding: 0;
  list-style: none;
}

.portals label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
}

.portals input {
  accent-color: var(--accent);
}
</style>
