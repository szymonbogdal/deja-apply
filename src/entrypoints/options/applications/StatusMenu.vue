<script setup lang="ts">
import { statusLabel } from '@/components/match-text';
import { STATUSES, type Status } from '@/lib/matching/types';
import PopMenu from '../ui/PopMenu.vue';
import { t } from '@/platform/i18n';

defineProps<{ status: Status }>();
const emit = defineEmits<{ change: [status: Status] }>();
</script>

<template>
  <PopMenu>
    <template #trigger="{ toggle }">
      <button class="st" :class="`st-${status}`" type="button" :title="t('changeStatus')" @click.stop="toggle">
        {{ statusLabel(status) }}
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
      <span class="st" :class="`st-${option}`">{{ statusLabel(option) }} </span>
    </button>
  </PopMenu>
</template>
