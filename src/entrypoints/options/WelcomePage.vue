<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { browser, type Browser } from 'wxt/browser';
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
    <h1>Welcome to DejaApply</h1>
    <p>
      DejaApply marks the offers and companies you have already applied to, on every job board. When you click “Apply”
      on an offer, it asks you afterwards whether you sent the application, and saves your answer in this browser.
    </p>
    <div v-if="pinned === false" class="card">
      <b>Pin DejaApply to the toolbar</b>
      <p class="muted">
        Click the puzzle piece next to the address bar, then the pin next to DejaApply. The number on its icon counts
        what waits for your decision, like the offers you clicked “Apply” on.
      </p>
    </div>
    <p v-else-if="pinned" class="ok">DejaApply is pinned: watch the number on its icon.</p>
    <AllSitesAccess />
    <p><a class="btn primary" href="#applications">Go to your applications</a></p>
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
