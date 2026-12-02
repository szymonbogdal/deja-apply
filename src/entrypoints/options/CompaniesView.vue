<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { namePair, similarPairs, type Company, type CompanyName } from '@/lib/companies/companies';
import { fold } from '@/lib/matching/normalize';
import { formatAppliedDate, STATUS_LABELS } from '@/lib/matching/describe';
import { STATUSES } from '@/lib/matching/types';
import { loadDifferentCompanies, markDifferentCompanies } from '@/platform/storage';
import { joinCompany, leaveCompany } from './company-changes';
import CompanyAvatar from './CompanyAvatar.vue';
import CompanyCombobox from './CompanyCombobox.vue';
import NameChip from './NameChip.vue';
import { run } from './toast';

const props = defineProps<{ companies: Company[] }>();

const query = ref('');
const adding = ref<string | null>(null);
const different = ref(new Set<string>());

const reloadDifferent = async () => (different.value = await loadDifferentCompanies());
onMounted(reloadDifferent);

const pairs = computed(() => similarPairs(props.companies, different.value));

const shown = computed(() => {
  const q = fold(query.value.trim());
  return q ? props.companies.filter((c) => c.names.some((n) => fold(n.name).includes(q))) : props.companies;
});

const statuses = (company: Company) => STATUSES.filter((status) => company.apps.some((app) => app.status === status));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

async function join(name: string, company: Company) {
  if (await run(() => joinCompany(name, company))) adding.value = null;
}

const leave = async (name: CompanyName, company: Company) => {
  await run(() => leaveCompany(name, company));
  await reloadDifferent();
};

async function markDifferent(a: Company, b: Company) {
  await run(() => markDifferentCompanies(namePair(a.key, b.key)));
  await reloadDifferent();
}
</script>

<template>
  <header class="head">
    <h1>Companies</h1>
    <span class="muted">Names linked here count as one company in every mark.</span>
  </header>

  <label class="search find">
    <AppIcon name="search" />
    <input v-model="query" class="input" type="search" placeholder="Search companies…" aria-label="Search" />
  </label>

  <section v-if="pairs.length" class="suggestions">
    <h2>Possibly the same company</h2>
    <div v-for="[a, b] in pairs" :key="`${a.key}|${b.key}`" class="pair">
      <CompanyAvatar :name="a.name" small />
      <b>{{ a.name }}</b>
      <span class="muted">{{ a.apps.length }}</span>
      <span class="muted">and</span>
      <b>{{ b.name }}</b>
      <span class="muted">{{ b.apps.length }}</span>
      <span class="push">
        <button class="btn sm primary" type="button" @click="join(b.name, a)">
          <AppIcon name="merge" />Same company
        </button>
        <button class="btn sm quiet" type="button" @click="markDifferent(a, b)">Different</button>
      </span>
    </div>
  </section>

  <p v-if="companies.length === 0" class="empty muted">No companies yet: they come from your applications.</p>
  <p v-else-if="shown.length === 0" class="empty muted">No company matches “{{ query.trim() }}”.</p>

  <div class="cards">
    <article v-for="company in shown" :key="company.key" class="card">
      <CompanyAvatar :name="company.name" />
      <div class="about">
        <div class="names">
          <b>{{ company.name }}</b>
          <NameChip
            v-for="name in company.names.slice(1)"
            :key="name.key"
            :name="name.name"
            @separate="leave(name, company)"
          />
        </div>
        <div class="meta">
          {{ plural(company.apps.length, 'application') }} · last {{ formatAppliedDate(company.apps[0]!.appliedAt) }}
        </div>
      </div>
      <div class="statuses">
        <span v-for="status in statuses(company)" :key="status" class="st" :class="`st-${status}`">
          {{ STATUS_LABELS[status] }}
        </span>
      </div>
      <CompanyCombobox
        v-if="adding === company.key"
        class="combo"
        :company="company"
        :companies="companies"
        @merge="join($event, company)"
        @cancel="adding = null"
      />
      <button v-else class="btn sm add" type="button" @click="adding = company.key">
        <AppIcon name="merge" />Add a name
      </button>
    </article>
  </div>
</template>

<style scoped>
.find {
  max-width: 340px;
  margin: 0 0 14px;
}

.suggestions {
  display: grid;
  gap: 8px;
  margin-bottom: 16px;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--m-likely) 40%, var(--line));
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--m-likely) 7%, var(--surface));
}

.suggestions h2 {
  margin: 0;
  font-size: 13px;
}

.pair {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.push {
  display: flex;
  gap: 4px;
  margin-left: auto;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}

.card {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  align-content: start;
  gap: 10px 12px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

.names {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.names b {
  font-size: 14px;
}

.statuses,
.add,
.combo {
  grid-column: 1 / -1;
}

.statuses {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.add {
  justify-self: start;
}

.empty {
  padding: 40px 0;
  text-align: center;
}
</style>
