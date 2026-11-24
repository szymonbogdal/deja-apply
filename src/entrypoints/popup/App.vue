<script setup lang="ts">
const name = 'DejaApply';
</script>

<template>
  <main class="popup">
    <h1>{{ name }}</h1>
  </main>
</template>

<style scoped>
.popup {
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
</style>
