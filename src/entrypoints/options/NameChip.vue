<script setup lang="ts">
defineProps<{ name: string }>();
const emit = defineEmits<{ separate: [] }>();
</script>

<template>
  <span class="chip">
    {{ name }}
    <button type="button" :title="`${name} is a different company`" aria-label="Separate" @click="emit('separate')">
      ×
    </button>
  </span>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 0 2px 0 8px;
  border: 1px dashed var(--line);
  border-radius: 999px;
  color: var(--muted);
  font-size: 12px;
}

button {
  padding: 0 5px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--muted);
}

button:hover {
  color: var(--danger);
}
</style>
