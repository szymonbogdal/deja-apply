<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import { t } from '@/platform/i18n';

defineProps<{ placeholder: string }>();
const query = defineModel<string>({ required: true });
</script>

<template>
  <label class="search">
    <AppIcon name="search" />
    <input
      v-model="query"
      class="input"
      type="search"
      :placeholder="placeholder"
      :aria-label="t('search')"
      autocomplete="off"
    />
  </label>
</template>
