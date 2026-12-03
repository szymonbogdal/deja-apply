<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { statusLabel } from '@/components/match-text';
import { namePair, similarPairs, type Company } from '@/lib/companies/companies';
import { fold } from '@/lib/matching/normalize';
import { STATUSES } from '@/lib/matching/types';
import { t } from '@/platform/i18n';
import { loadDifferentCompanies, markDifferentCompanies } from '@/platform/storage';
import { joinCompany } from './companies/company-changes';
import { describeCompany } from './companies/describe-company';
import CompanyAvatar from './companies/CompanyAvatar.vue';
import CompanyPanel from './companies/CompanyPanel.vue';
import ComparePanel from './companies/ComparePanel.vue';
import { companyLink } from './links';
import { useSortOrder } from './sort-order';
import { run } from './toast';
import SortSelect from './ui/SortSelect.vue';

const props = defineProps<{
  companies: Company[];
  companyIndex: Map<string, Company>;
  focusKey?: string;
  loaded: boolean;
}>();

const SORT_ORDERS = { name: t('sortName'), recent: t('sortRecent') };

const query = ref('');
const sort = useSortOrder('companies', SORT_ORDERS);
const different = ref(new Set<string>());
const comparing = ref<[Company, Company] | null>(null);

const reloadDifferent = async () => (different.value = await loadDifferentCompanies());
onMounted(reloadDifferent);

const pairs = computed(() => similarPairs(props.companies, different.value));

const sorted = computed(() =>
  sort.value === 'recent'
    ? [...props.companies].sort((a, b) => b.apps[0]!.appliedAt.localeCompare(a.apps[0]!.appliedAt))
    : props.companies,
);

const shown = computed(() => {
  const q = fold(query.value.trim());
  return q ? sorted.value.filter((c) => c.names.some((n) => fold(n.name).includes(q))) : sorted.value;
});

const selected = computed(() => (props.focusKey ? props.companyIndex.get(props.focusKey) : undefined));

const statuses = (company: Company) => STATUSES.filter((status) => company.apps.some((app) => app.status === status));

const open = (company: Company) => (location.hash = companyLink(company.key));
const close = () => (location.hash = 'companies');

async function join([a, b]: [Company, Company]) {
  if (await run(() => joinCompany(b.name, a))) comparing.value = null;
}

async function markDifferent([a, b]: [Company, Company]) {
  await run(() => markDifferentCompanies(namePair(a.key, b.key)));
  comparing.value = null;
  await reloadDifferent();
}
</script>

<template>
  <header class="head">
    <h1>{{ t('navCompanies') }}</h1>
    <span class="muted">{{ t('companiesIntro') }}</span>
  </header>

  <div class="toolbar">
    <label class="search find">
      <AppIcon name="search" />
      <input
        v-model="query"
        class="input"
        type="search"
        :placeholder="t('companiesSearch')"
        :aria-label="t('search')"
      />
    </label>
    <SortSelect v-model="sort" :options="SORT_ORDERS" />
  </div>

  <section v-if="pairs.length" class="suggestions">
    <h2>{{ t('companiesSimilar') }}</h2>
    <div v-for="pair in pairs" :key="`${pair[0].key}|${pair[1].key}`" class="pair">
      <CompanyAvatar :name="pair[0].name" small />
      <b>{{ pair[0].name }}</b>
      <span class="muted">{{ pair[0].apps.length }}</span>
      <span class="muted">{{ t('and') }}</span>
      <b>{{ pair[1].name }}</b>
      <span class="muted">{{ pair[1].apps.length }}</span>
      <span class="push">
        <button class="btn sm" type="button" @click="comparing = pair">{{ t('compare') }}</button>
        <button class="btn sm primary" type="button" @click="join(pair)">
          <AppIcon name="merge" />{{ t('sameCompany') }}
        </button>
        <button class="btn sm quiet" type="button" @click="markDifferent(pair)">{{ t('differentCompanies') }}</button>
      </span>
    </div>
  </section>

  <p v-if="focusKey && loaded && !selected" class="banner">{{ t('companyGone') }}</p>
  <p v-if="companies.length === 0" class="empty muted">{{ t('companiesEmpty') }}</p>
  <p v-else-if="shown.length === 0" class="empty muted">{{ t('companiesNoMatch', query.trim()) }}</p>

  <div class="cards">
    <button
      v-for="company in shown"
      :key="company.key"
      class="card"
      :class="{ selected: company === selected }"
      type="button"
      @click="open(company)"
    >
      <CompanyAvatar :name="company.name" />
      <div class="about">
        <div class="names">
          <b>{{ company.name }}</b>
          <span v-if="company.names.length > 1" class="aka">
            {{
              t(
                'alsoNamed',
                company.names
                  .slice(1)
                  .map((n) => n.name)
                  .join(', '),
              )
            }}
          </span>
        </div>
        <div class="meta">{{ describeCompany(company) }}</div>
      </div>
      <div class="statuses">
        <span v-for="status in statuses(company)" :key="status" class="st" :class="`st-${status}`">
          {{ statusLabel(status) }}
        </span>
      </div>
    </button>
  </div>

  <CompanyPanel
    v-if="selected"
    :company="selected"
    :companies="companies"
    @close="close"
    @separated="reloadDifferent"
  />
  <ComparePanel
    v-if="comparing"
    :pair="comparing"
    @close="comparing = null"
    @same="join(comparing)"
    @different="markDifferent(comparing)"
  />
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 14px;
}

.find {
  flex: 1;
  min-width: 220px;
  max-width: 340px;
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
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.card:hover {
  border-color: var(--muted);
}

.card.selected {
  border-color: var(--accent);
}

.names {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
}

.names b {
  font-size: 14px;
}

.aka {
  color: var(--muted);
  font-size: 12px;
}

.statuses {
  display: flex;
  flex-wrap: wrap;
  grid-column: 1 / -1;
  gap: 4px;
}

.banner {
  margin: 0 0 14px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

.empty {
  padding: 40px 0;
  text-align: center;
}
</style>
