<script setup lang="ts">
import { computed, ref } from 'vue';
import { STATUS_LABELS } from '@/lib/matching/describe';
import { fold } from '@/lib/matching/normalize';
import { STATUSES, type Application, type Status } from '@/lib/matching/types';
import ApplicationItem from './ApplicationItem.vue';

const props = defineProps<{ applications: Application[] }>();

const query = ref('');
const statusFilter = ref<Status | ''>('');

const companies = computed(() =>
  [...new Set(props.applications.map((a) => a.company))].sort((a, b) => a.localeCompare(b)),
);

const filtered = computed(() => {
  const words = fold(query.value).split(/\s+/).filter(Boolean);
  return props.applications.filter((app) => {
    if (statusFilter.value && app.status !== statusFilter.value) return false;
    const text = fold([app.company, app.title, app.notes, app.salary, ...app.urls].join(' '));
    return words.every((word) => text.includes(word));
  });
});
</script>

<template>
  <section>
    <div class="row filters">
      <input
        v-model="query"
        class="grow"
        type="search"
        placeholder="Search companies, job titles, notes…"
        aria-label="Search"
      />
      <select v-model="statusFilter" aria-label="Status">
        <option value="">All statuses</option>
        <option v-for="status in STATUSES" :key="status" :value="status">{{ STATUS_LABELS[status] }}</option>
      </select>
    </div>

    <p v-if="applications.length === 0" class="muted">
      No applications yet. Save offers with the “+ Save” buttons on job boards, or import a backup.
    </p>
    <p v-else-if="filtered.length === 0" class="muted">Nothing matches the search.</p>
    <p v-else class="muted small">{{ filtered.length }} of {{ applications.length }}</p>

    <datalist id="companies">
      <option v-for="company in companies" :key="company" :value="company" />
    </datalist>

    <ul>
      <ApplicationItem v-for="app in filtered" :key="app.id" :app="app" companies-list="companies" />
    </ul>
  </section>
</template>

<style scoped>
.filters {
  margin-bottom: 8px;
}

.filters select {
  width: auto;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
