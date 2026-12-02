<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ name: string; small?: boolean }>();

const COLORS = ['#3b6fd8', '#7c4dce', '#0f8a7a', '#c2571a', '#b8336a', '#4f7a28', '#2b6c94', '#8a5a14'];

const initials = computed(() => {
  const words = props.name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const letters = words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
});

const color = computed(() => COLORS[[...props.name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLORS.length]);
</script>

<template>
  <span class="avatar" :class="{ small }" :style="{ background: color }" aria-hidden="true">{{ initials }}</span>
</template>

<style scoped>
.avatar {
  display: grid;
  flex: none;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
}

.avatar.small {
  width: 24px;
  height: 24px;
  font-size: 10.5px;
}
</style>
