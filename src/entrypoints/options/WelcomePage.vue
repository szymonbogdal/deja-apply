<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { browser, type Browser } from 'wxt/browser';
import { t } from '@/platform/i18n';
import AllSitesAccess from './sites/AllSitesAccess.vue';

const pinned = ref<boolean | null>(null);

const onSettingsChange = (change: Browser.action.UserSettingsChange) => {
  if (change.isOnToolbar !== undefined) pinned.value = change.isOnToolbar;
};

onMounted(async () => {
  pinned.value = (await browser.action.getUserSettings()).isOnToolbar;
  browser.action.onUserSettingsChanged.addListener(onSettingsChange);
});
onUnmounted(() => browser.action.onUserSettingsChanged.removeListener(onSettingsChange));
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
    <AllSitesAccess />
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
</style>
