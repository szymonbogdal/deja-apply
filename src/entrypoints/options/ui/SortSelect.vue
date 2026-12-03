<script setup lang="ts" generic="T extends string">
import { computed } from 'vue';
import { t } from '@/platform/i18n';
import PopMenu from './PopMenu.vue';

const props = defineProps<{ options: Record<T, string> }>();
const order = defineModel<T>({ required: true });

const entries = computed(() => Object.entries(props.options) as [T, string][]);
</script>

<template>
  <PopMenu>
    <template #trigger="{ toggle }">
      <button class="sort" type="button" :title="t('changeOrder')" @click.stop="toggle">
        <span class="muted">{{ t('sortBy') }}</span>
        {{ options[order] }}
      </button>
    </template>
    <button
      v-for="[value, label] in entries"
      :key="value"
      :class="{ current: value === order }"
      type="button"
      role="menuitem"
      @click="order = value"
    >
      {{ label }}
    </button>
  </PopMenu>
</template>

<style scoped>
.sort {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px 3px 11px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: var(--fg);
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
}

.sort:hover {
  border-color: var(--muted);
}

.sort .muted {
  font-weight: 400;
}

.sort::after {
  content: '';
  margin-left: 2px;
  border: 4px solid transparent;
  border-top-color: currentColor;
  border-bottom-width: 0;
  opacity: 0.6;
}
</style>
