<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { searchApplications, type Company } from '@/lib/companies/companies';
import { noReplyDays } from '@/lib/matching/describe';
import { CLOSED, IN_PROGRESS, IN_TALKS, type Application, type CompanyAlias } from '@/lib/matching/types';
import { changeStatus } from './applications/application-changes';
import ApplicationPanel from './applications/ApplicationPanel.vue';
import ApplicationRow from './applications/ApplicationRow.vue';
import NewApplicationPanel from './applications/NewApplicationPanel.vue';
import { applicationLink, companyLink } from './links';
import { useSortOrder } from './sort-order';
import { run } from './toast';
import SortSelect from './ui/SortSelect.vue';

const props = defineProps<{
  applications: Application[];
  aliases: CompanyAlias[];
  companies: Company[];
  companyIndex: Map<string, Company>;
  focusId?: string;
  loaded: boolean;
}>();

type FilterKey = 'all' | 'active' | 'talks' | 'offers' | 'no-reply' | 'closed' | 'not-interested';

const FILTERS: { key: FilterKey; label: string; test: (app: Application) => boolean }[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'active', label: 'In progress', test: (app) => IN_PROGRESS.includes(app.status) },
  { key: 'talks', label: 'Interviews', test: (app) => IN_TALKS.includes(app.status) },
  { key: 'offers', label: 'Offers', test: (app) => app.status === 'offer' },
  { key: 'no-reply', label: 'No reply 30+ days', test: (app) => noReplyDays(app) !== null },
  { key: 'closed', label: 'Closed', test: (app) => CLOSED.includes(app.status) },
  { key: 'not-interested', label: 'Not interested', test: (app) => app.status === 'not-interested' },
];

const SORT_ORDERS = { applied: 'Date applied', company: 'Company' };

const query = ref('');
const sort = useSortOrder('applications', SORT_ORDERS);
const filter = ref<FilterKey>('all');
const addingName = ref(false);
const adding = ref(false);

const matching = (key: FilterKey) => props.applications.filter(FILTERS.find((f) => f.key === key)!.test);
const counts = computed(() => Object.fromEntries(FILTERS.map((f) => [f.key, matching(f.key).length])));
const stats = computed<{ key: FilterKey; label: string }[]>(() => [
  { key: 'active', label: 'in progress' },
  { key: 'talks', label: 'interviews and tasks' },
  { key: 'offers', label: 'offers' },
  { key: 'no-reply', label: 'no reply for 30+ days' },
]);

const shown = computed(() => searchApplications(matching(filter.value), props.companyIndex, query.value));

interface Group {
  label: string;
  link?: string;
  apps: Application[];
}

function monthOf(app: Application): Omit<Group, 'apps'> {
  const [year, month] = app.appliedAt.split('-').map(Number) as [number, number];
  return { label: new Date(year, month - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) };
}

function companyOf(app: Application): Omit<Group, 'apps'> {
  const company = props.companyIndex.get(app.companyKey);
  return company ? { label: company.name, link: companyLink(company.key) } : { label: app.company };
}

function groupBy(apps: Application[], header: (app: Application) => Omit<Group, 'apps'>): Group[] {
  const groups: Group[] = [];
  for (const app of apps) {
    const group = header(app);
    if (groups.at(-1)?.label !== group.label) groups.push({ ...group, apps: [] });
    groups.at(-1)!.apps.push(app);
  }
  return groups;
}

const groups = computed<Group[]>(() => {
  if (sort.value === 'applied') return groupBy(shown.value, monthOf);
  const name = (app: Application) => companyOf(app).label;
  return groupBy(
    [...shown.value].sort((a, b) => name(a).localeCompare(name(b))),
    companyOf,
  );
});

const selected = computed(() => props.applications.find((app) => app.id === props.focusId));
const noReply = computed(() => matching('no-reply'));

function open(id: string, withCombo = false) {
  adding.value = false;
  addingName.value = withCombo;
  location.hash = applicationLink(id);
}

function startAdding() {
  close();
  adding.value = true;
}

function close() {
  addingName.value = false;
  location.hash = 'applications';
}

const closeNoReply = () => run(() => changeStatus(noReply.value, 'rejected'));

function clear() {
  query.value = '';
  filter.value = 'all';
}
</script>

<template>
  <header class="head">
    <h1>Applications</h1>
    <button class="btn primary add" type="button" @click="startAdding">Add application</button>
  </header>

  <div class="stats">
    <button
      v-for="stat in stats"
      :key="stat.key"
      type="button"
      :class="{ on: filter === stat.key }"
      @click="filter = filter === stat.key ? 'all' : stat.key"
    >
      <b>{{ counts[stat.key] }}</b>
      <span>{{ stat.label }}</span>
    </button>
  </div>

  <div class="toolbar">
    <label class="search">
      <AppIcon name="search" />
      <input
        v-model="query"
        class="input"
        type="search"
        placeholder="Search companies, titles, notes…"
        aria-label="Search"
        autocomplete="off"
      />
    </label>
    <SortSelect v-model="sort" :options="SORT_ORDERS" />
    <div class="chips" role="group" aria-label="Filter">
      <button
        v-for="item in FILTERS"
        :key="item.key"
        class="chip"
        :class="{ on: filter === item.key }"
        type="button"
        :aria-pressed="filter === item.key"
        @click="filter = item.key"
      >
        {{ item.label }} <span class="n">{{ counts[item.key] }}</span>
      </button>
    </div>
  </div>

  <p v-if="focusId && loaded && !selected" class="banner">This application no longer exists.</p>

  <div v-if="filter === 'no-reply' && noReply.length" class="banner">
    <p>
      <b
        >{{ noReply.length }} {{ noReply.length === 1 ? 'application' : 'applications' }} got no reply for over 30
        days.</b
      >
      Most applications end this way. Close them so they stop counting as in progress; marks on job boards stay.
    </p>
    <button class="btn primary" type="button" @click="closeNoReply">Move {{ noReply.length }} to Closed</button>
  </div>

  <p v-if="loaded && applications.length === 0" class="empty muted">
    No applications yet. Save offers with “✓ Applied” on job boards, add one by hand, or import a backup.
  </p>
  <p v-else-if="loaded && shown.length === 0" class="empty muted">
    Nothing matches.
    <button class="btn sm" type="button" @click="clear">Show all</button>
  </p>

  <section v-for="group in groups" :key="group.label">
    <h2 class="month">
      <a v-if="group.link" :href="group.link" title="Show the company">{{ group.label }}</a>
      <template v-else>{{ group.label }}</template>
    </h2>
    <div class="rows">
      <ApplicationRow
        v-for="app in group.apps"
        :key="app.id"
        :app="app"
        :company="companyIndex.get(app.companyKey)"
        :selected="app.id === focusId"
        @open="open(app.id)"
        @same-company="open(app.id, true)"
      />
    </div>
  </section>

  <NewApplicationPanel
    v-if="adding"
    :applications="applications"
    :aliases="aliases"
    @close="adding = false"
    @open="open"
  />
  <ApplicationPanel
    v-else-if="selected"
    :app="selected"
    :company="companyIndex.get(selected.companyKey)"
    :companies="companies"
    :adding-name="addingName"
    @close="close"
    @open="open"
  />
</template>

<style scoped>
.add {
  margin-left: auto;
}

.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.stats button {
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  text-align: left;
}

.stats button:hover {
  border-color: var(--muted);
}

.stats button.on {
  border-color: var(--accent);
}

.stats b {
  display: block;
  font-size: 22px;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.stats span {
  color: var(--muted);
  font-size: 12px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 14px 0 4px;
}

.toolbar .search {
  flex: 1;
  min-width: 220px;
  max-width: 340px;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: var(--muted);
  font-size: 12.5px;
}

.chip:hover {
  color: var(--fg);
}

.chip.on {
  border-color: var(--fg);
  color: var(--fg);
  font-weight: 600;
}

.chip .n {
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
}

.month {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: 0;
  padding: 12px 2px 6px;
  background: var(--bg);
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
}

.month a {
  color: inherit;
  text-decoration: none;
}

.month a:hover {
  color: var(--fg);
  text-decoration: underline;
}

.rows {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

.banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 10px 0 0;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

.banner p {
  flex: 1 1 300px;
  margin: 0;
}

.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 40px 0;
}
</style>
