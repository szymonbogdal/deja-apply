<script setup lang="ts">
import { STATUS_LABELS } from '@/lib/matching/describe';
import { STATUSES, type Status } from '@/lib/matching/types';
import PopMenu from '../ui/PopMenu.vue';

defineProps<{ status: Status }>();
const emit = defineEmits<{ change: [status: Status] }>();
</script>

<template>
  <PopMenu>
    <template #trigger="{ toggle }">
      <button class="st" :class="`st-${status}`" type="button" title="Change the status" @click.stop="toggle">
        {{ STATUS_LABELS[status] }}
      </button>
    </template>
    <button
      v-for="option in STATUSES"
      :key="option"
      :class="{ current: option === status }"
      type="button"
      role="menuitem"
      @click="option !== status && emit('change', option)"
    >
      <span class="st" :class="`st-${option}`">{{ STATUS_LABELS[option] }}</span>
    </button>
  </PopMenu>
</template>
