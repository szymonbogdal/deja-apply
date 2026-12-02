<script setup lang="ts">
import { computed } from 'vue';
import { ICONS, type IconData, type IconName } from './icons';

const props = defineProps<{ name: IconName }>();

const icon = computed<IconData>(() => ICONS[props.name]);
</script>

<template>
  <svg
    viewBox="0 0 16 16"
    aria-hidden="true"
    :fill="icon.filled ? 'currentColor' : 'none'"
    :stroke="icon.filled ? undefined : 'currentColor'"
    :stroke-width="icon.filled ? undefined : (icon.strokeWidth ?? 1.6)"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <component :is="shape.tag" v-for="(shape, i) in icon.shapes" :key="i" v-bind="shape.attrs" />
  </svg>
</template>
