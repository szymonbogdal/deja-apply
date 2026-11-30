<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { browser, type Browser } from 'wxt/browser';
import AllSitesAccess from './AllSitesAccess.vue';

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
    <h2>Welcome to DejaApply</h2>
    <p>
      DejaApply marks the offers and companies you have already applied to, on every job board. When you click “Apply”
      on an offer, it asks you afterwards whether you sent the application, and saves your answer in this browser.
    </p>
    <div v-if="pinned === false" class="box">
      <strong>Pin DejaApply to the toolbar</strong>
      <p class="small">
        Click the puzzle piece next to the address bar, then the pin next to DejaApply. The number on its icon counts
        what waits for your decision, like the offers you clicked “Apply” on.
      </p>
    </div>
    <p v-else-if="pinned" class="ok small">DejaApply is pinned: watch the number on its icon.</p>
    <AllSitesAccess />
    <p><a href="#applications">Go to your applications</a></p>
  </section>
</template>

<style scoped>
.welcome {
  display: grid;
  gap: 12px;
  max-width: 640px;
}

p {
  margin: 0;
}
</style>
