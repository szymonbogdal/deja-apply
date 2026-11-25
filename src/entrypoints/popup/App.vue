<script setup lang="ts">
import { browser } from 'wxt/browser';

const name = 'DejaApply';

async function openApplications() {
  await browser.runtime.openOptionsPage();
  window.close();
}
</script>

<template>
  <main class="popup">
    <h1>{{ name }}</h1>
    <button type="button" @click="openApplications">Your applications</button>
  </main>
</template>

<style scoped>
.popup {
  display: grid;
  gap: 8px;
  min-width: 240px;
  padding: 12px 16px;
  font:
    14px/1.4 system-ui,
    sans-serif;
}

h1 {
  margin: 0;
  font-size: 16px;
}

button {
  padding: 6px 12px;
  border: 1px solid #2563eb;
  border-radius: 6px;
  background: #2563eb;
  color: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

button:hover {
  background: #1d4ed8;
}
</style>
