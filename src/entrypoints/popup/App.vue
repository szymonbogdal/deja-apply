<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import { browser } from 'wxt/browser';
import AppIcon from '@/components/AppIcon.vue';
import { groupCompanies, indexCompanies, searchApplications } from '@/lib/companies/companies';
import { mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS, coveredByBuiltIn, findPortal, listSelectors, siteDomain } from '@/lib/config/portals';
import { isPortalDomain } from '@/lib/config/validate';
import { listAliases } from '@/lib/db/aliases';
import { listApplications } from '@/lib/db/applications';
import { DejaApplyDb } from '@/lib/db/schema';
import { listStoppedWorking } from '@/lib/health/history';
import { formatAppliedDate, STATUS_LABELS } from '@/lib/matching/describe';
import { IN_PROGRESS, IN_TALKS, type Application, type CompanyAlias } from '@/lib/matching/types';
import { injectContentScript } from '@/platform/content-scripts';
import { sendToTab, type OfferSetup, type PickerMode } from '@/platform/messages';
import { hasHostAccess, requestHostAccess } from '@/platform/permissions';
import { loadListHistory, loadLocalPortals, watchStorage } from '@/platform/storage';
import PendingList from './PendingList.vue';

interface Site {
  tabId: number;
  domain: string;
  known: boolean;
  access: boolean;
  hasList: boolean;
  listStopped: boolean;
  hasOffer: boolean;
  hasMarker: boolean;
}

interface Check {
  label: string;
  ok: boolean;
  note?: string;
  proposed?: boolean;
  action: string;
  title: string;
  mode: PickerMode;
}

const SHOWN_HITS = 5;

const db = new DejaApplyDb();
const applications = shallowRef<Application[]>([]);
const aliases = shallowRef<CompanyAlias[]>([]);
const site = ref<Site | null>(null);
const busy = ref(false);
const error = ref('');
const markerProposed = ref(false);
const offerSetup = ref<OfferSetup | null>(null);
const query = ref('');

async function loadData() {
  [applications.value, aliases.value] = await Promise.all([listApplications(db), listAliases(db)]);
}

onUnmounted(watchStorage({ onDataChange: () => void loadData() }));

onMounted(async () => {
  void loadData();
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined || !tab.url) return;
  const url = new URL(tab.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  const config = mergePortals(BUILTIN_PORTALS, await loadLocalPortals());
  const domain = siteDomain(config, url.hostname);
  if (!isPortalDomain(domain)) return;
  const entry = findPortal(config, url.hostname);
  const list = listSelectors(entry);
  site.value = {
    tabId: tab.id,
    domain,
    known: !!entry,
    access: coveredByBuiltIn(domain) || (await hasHostAccess(domain)),
    hasList: !!list,
    listStopped: !!list && listStoppedWorking(await loadListHistory(domain)),
    hasOffer: !!entry?.offer,
    hasMarker: !!list?.applied,
  };
  if (!entry || !site.value.access) return;
  const hints = await sendToTab(tab.id, { type: 'pageHints' }).catch(() => null);
  markerProposed.value = !!list && !list.applied && !!hints?.marker;
  offerSetup.value = hints?.offerSetup ?? null;
});

const count = (statuses: readonly string[]) => applications.value.filter((app) => statuses.includes(app.status)).length;
const stats = computed(() => [
  { value: count(IN_PROGRESS), label: 'in progress' },
  { value: count(IN_TALKS), label: 'interviews' },
  { value: count(['offer']), label: 'offers' },
]);

const companies = computed(() => indexCompanies(groupCompanies(applications.value, aliases.value)));
const hits = computed(() =>
  query.value.trim() ? searchApplications(applications.value, companies.value, query.value).slice(0, SHOWN_HITS) : [],
);
const mainName = (app: Application) => {
  const name = companies.value.get(app.companyKey)?.name;
  return name && name !== app.company ? name : null;
};

const checks = computed<Check[]>(() => {
  const s = site.value;
  if (!s) return [];
  const offerNote: Record<OfferSetup, string> = {
    unread: 'Cannot read the offer on this page',
    apply: 'The “Apply” button is not set up, so DejaApply cannot ask whether you applied',
  };
  const list: Check[] = [
    {
      label: 'Offer lists',
      ok: s.hasList && !s.listStopped,
      proposed: s.listStopped,
      note: s.listStopped ? 'Found no offers here, though it used to' : undefined,
      action: s.hasList ? 'Fix' : 'Set up',
      title: 'Open a page that lists many offers, like search results, and pick what DejaApply reads there',
      mode: 'list',
    },
    {
      label: 'Offer pages',
      ok: s.hasOffer && !offerSetup.value,
      note: offerSetup.value ? offerNote[offerSetup.value] : undefined,
      action: s.hasOffer ? 'Fix' : 'Set up',
      title: 'Open the page of a single offer and pick its job title, company and “Apply” button',
      mode: 'offer',
    },
  ];
  if (s.hasList) {
    list.push({
      label: '“Applied” marker',
      ok: s.hasMarker,
      proposed: markerProposed.value,
      note: markerProposed.value
        ? 'Found on this page: check it'
        : s.hasMarker
          ? undefined
          : 'Once you apply to an offer here, pick how the site marks it',
      action: s.hasMarker ? 'Fix' : markerProposed.value ? 'Check' : 'Set up',
      title: 'Pick the marker the site shows on offers you have applied to, so DejaApply saves them on its own',
      mode: 'marker',
    });
  }
  return list;
});

async function openPicker(tabId: number, mode: PickerMode) {
  try {
    await sendToTab(tabId, { type: 'openPicker', mode });
  } catch {
    await injectContentScript(tabId);
    await sendToTab(tabId, { type: 'openPicker', mode });
  }
}

async function allowSite(s: Site) {
  if (!(await requestHostAccess([s.domain]))) return;
  s.access = true;
  if (s.known) await injectContentScript(s.tabId).catch(() => undefined);
}

async function setUpSite({ tabId, domain, access }: Site, mode: PickerMode) {
  // Asked before anything is awaited: Chrome shows the prompt only during the click.
  const granted = access ? Promise.resolve(true) : requestHostAccess([domain]);
  busy.value = true;
  error.value = '';
  try {
    if (!(await granted)) {
      error.value = `Without access to ${domain}, DejaApply cannot mark offers there.`;
      return;
    }
    await openPicker(tabId, mode);
    window.close();
  } catch (e) {
    error.value = `Could not start on this page: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    busy.value = false;
  }
}

async function openPage(hash = '') {
  await browser.tabs.create({ url: `${browser.runtime.getURL('/options.html')}${hash}` });
  window.close();
}

const openApplication = (app: Application) => openPage(`#applications/${encodeURIComponent(app.id)}`);

function openFirstHit() {
  const [first] = hits.value;
  if (first) void openApplication(first);
}
</script>

<template>
  <main class="popup">
    <header class="head">
      <span class="logo"><AppIcon name="logo" /></span>
      <b>DejaApply</b>
      <button class="ibtn" type="button" title="Open your applications" @click="openPage()">
        <AppIcon name="open" />
      </button>
    </header>

    <section class="section">
      <div class="stats">
        <div v-for="stat in stats" :key="stat.label">
          <b>{{ stat.value }}</b>
          <span>{{ stat.label }}</span>
        </div>
      </div>
    </section>

    <PendingList />

    <section v-if="site" class="section">
      <div class="site">
        <b>{{ site.domain }}</b>
        <span class="st" :class="site.known && site.access ? 'st-offer' : 'st-withdrawn'">
          {{ !site.known ? 'Not set up' : site.access ? 'Marks offers' : 'No access' }}
        </span>
      </div>
      <ul class="checks">
        <li>
          <span :class="site.access ? 'yes' : 'no'">{{ site.access ? '✓' : '!' }}</span>
          <span class="label">
            Access to this site
            <span v-if="!site.access" class="meta">Without it, DejaApply cannot read or mark offers here</span>
          </span>
          <button
            v-if="!site.access"
            class="btn sm primary"
            type="button"
            title="Let DejaApply read this site, so it can mark the offers you have applied to"
            :disabled="busy"
            @click="allowSite(site)"
          >
            Allow
          </button>
        </li>
        <li v-for="check in checks" :key="check.mode">
          <span :class="check.ok ? 'yes' : 'no'">{{ check.ok ? '✓' : '!' }}</span>
          <span class="label">
            {{ check.label }}
            <span v-if="check.note" class="meta">{{ check.note }}</span>
          </span>
          <span v-if="check.proposed" class="count">1</span>
          <button
            class="btn sm"
            :class="{ quiet: check.ok, primary: check.proposed }"
            type="button"
            :title="check.title"
            :disabled="busy"
            @click="setUpSite(site, check.mode)"
          >
            {{ check.action }}
          </button>
        </li>
      </ul>
      <p v-if="error" class="err">{{ error }}</p>
    </section>

    <section class="section">
      <label class="search">
        <AppIcon name="search" />
        <input
          v-model="query"
          class="input"
          type="search"
          placeholder="Have I applied to…? Company or job title"
          aria-label="Search your applications"
          autocomplete="off"
          @keydown.enter="openFirstHit"
        />
      </label>
      <div v-if="query.trim()" class="hits">
        <button v-for="app in hits" :key="app.id" class="hit" type="button" @click="openApplication(app)">
          <span class="who">
            <b>{{ app.company }}</b>
            <span v-if="mainName(app)" class="meta"> as {{ mainName(app) }}</span>
            <span class="meta"> · {{ formatAppliedDate(app.appliedAt) }}</span>
          </span>
          <span class="st" :class="`st-${app.status}`">{{ STATUS_LABELS[app.status] }}</span>
          <span class="title muted">{{ app.title }}</span>
        </button>
        <p v-if="hits.length === 0" class="muted empty">No applications to “{{ query.trim() }}”.</p>
      </div>
    </section>
  </main>
</template>

<style>
body {
  background: var(--surface);
}

.popup {
  width: 340px;
}

.popup .section {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
}

.popup .section:last-child {
  border-bottom: 0;
}

.popup .section h2 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
}
</style>

<style scoped>
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}

.head .ibtn {
  margin-left: auto;
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.stats div {
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.stats b {
  display: block;
  font-size: 18px;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.stats span {
  color: var(--muted);
  font-size: 11.5px;
}

.site {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
}

.site .st {
  margin-left: auto;
}

.checks {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.checks li {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 30px;
}

.checks .label {
  display: grid;
  flex: 1;
  min-width: 0;
}

.yes,
.no {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  font-size: 11px;
  font-weight: 700;
}

.yes {
  background: color-mix(in srgb, var(--m-same) 18%, var(--surface));
  color: var(--m-same);
}

.no {
  background: color-mix(in srgb, var(--m-likely) 20%, var(--surface));
  color: var(--m-likely);
}

.hits {
  display: grid;
  gap: 2px;
}

.hit {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px 8px;
  align-items: center;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  text-align: left;
}

.hit:hover,
.hit:focus-visible {
  background: var(--surface-2);
}

.hit .who,
.hit .title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hit .title {
  grid-column: 1 / -1;
}

.empty {
  margin: 0;
  padding: 6px 8px;
}

p {
  margin: 0;
}
</style>
