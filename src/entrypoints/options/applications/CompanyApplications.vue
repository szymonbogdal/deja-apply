<script setup lang="ts">
import type { Application, Status } from '@/lib/matching/types';
import { formatDate, t } from '@/platform/i18n';
import { run } from '../toast';
import { changeStatus } from './application-changes';
import { siteOf } from './offer-links';
import StatusMenu from './StatusMenu.vue';

defineProps<{ apps: Application[] }>();
const emit = defineEmits<{ open: [id: string] }>();

const setStatus = (app: Application, status: Status) => run(() => changeStatus([app], status));
</script>

<template>
  <div class="apps">
    <div
      v-for="app in apps"
      :key="app.id"
      class="app"
      role="button"
      tabindex="0"
      :title="t('openApplication')"
      @click="emit('open', app.id)"
      @keydown.enter.self="emit('open', app.id)"
    >
      <span class="text">
        <span class="title">{{ app.title }}</span>
        <span class="meta">{{ [formatDate(app.appliedAt), siteOf(app)].filter(Boolean).join(' · ') }}</span>
      </span>
      <StatusMenu :status="app.status" @change="setStatus(app, $event)" />
    </div>
  </div>
</template>

<style scoped>
.apps {
  display: grid;
  gap: 2px;
  padding: 6px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.app {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  padding: 5px 6px;
  border-radius: 6px;
  cursor: pointer;
}

.app:hover {
  background: var(--surface);
}

.text {
  display: grid;
  min-width: 0;
}

.title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
