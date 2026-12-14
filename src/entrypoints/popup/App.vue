<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import { browser } from 'wxt/browser';
import AppIcon from '@/components/AppIcon.vue';
import { errorText } from '@/components/error-text';
import { statusLabel } from '@/components/match-text';
import { applicationLink } from '@/components/options-links';
import { groupCompanies, indexCompanies, searchApplications } from '@/lib/companies/companies';
import { enablePortals, mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS, findPortal, listSelectors, siteDomain } from '@/lib/config/portals';
import { isPortalDomain } from '@/lib/config/validate';
import { listAliases } from '@/lib/db/aliases';
import { listApplications } from '@/lib/db/applications';
import { DejaApplyDb } from '@/lib/db/schema';
import { listStoppedWorking } from '@/lib/health/history';
import { IN_PROGRESS, IN_TALKS, type Application, type CompanyAlias, type Status } from '@/lib/matching/types';
import { injectContentScript } from '@/platform/content-scripts';
import { formatDate, t, tn, type MessageKey, type PluralKey } from '@/platform/i18n';
import { sendToTab, type OfferSetup, type PickerMode } from '@/platform/messages';
import { hasHostAccess, requestHostAccess } from '@/platform/permissions';
import { loadListHistory, loadLocalPortals, saveLocalPortals, watchStorage } from '@/platform/storage';
import PendingList from './PendingList.vue';

type SiteState = 'off' | 'not-set-up' | 'no-access' | 'on';

interface Site {
  tabId: number;
  domain: string;
  state: SiteState;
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

const STATE_LABELS: Record<SiteState, MessageKey> = {
  off: 'portalOff',
  'not-set-up': 'siteNotSetUp',
  'no-access': 'siteNoAccess',
  on: 'siteMarksOffers',
};

const STATS: { statuses: readonly Status[]; label: PluralKey }[] = [
  { statuses: IN_PROGRESS, label: 'statInProgress' },
  { statuses: IN_TALKS, label: 'statInterviews' },
  { statuses: ['offer'], label: 'statOffers' },
];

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

function stateOf(builtIn: boolean, known: boolean, access: boolean): SiteState {
  if (builtIn && !(known && access)) return 'off';
  if (!known) return 'not-set-up';
  return access ? 'on' : 'no-access';
}

async function loadSite() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined || !tab.url) return;
  const url = new URL(tab.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  const config = mergePortals(BUILTIN_PORTALS, await loadLocalPortals());
  // A turned off built-in portal is left out of the merged config, but still names the site, to be turned on here.
  const domain = siteDomain({ ...BUILTIN_PORTALS, ...config }, url.hostname);
  if (!isPortalDomain(domain)) return;
  const entry = findPortal(config, url.hostname);
  const list = listSelectors(entry);
  const access = await hasHostAccess(domain);
  site.value = {
    tabId: tab.id,
    domain,
    state: stateOf(domain in BUILTIN_PORTALS, !!entry, access),
    known: !!entry,
    access,
    hasList: !!list,
    listStopped: !!list && listStoppedWorking(await loadListHistory(domain)),
    hasOffer: !!entry?.offer,
    hasMarker: !!list?.applied,
  };
  if (!entry || !access) return;
  const hints = await sendToTab(tab.id, { type: 'pageHints' }).catch(() => null);
  markerProposed.value = !!list && !list.applied && !!hints?.marker;
  offerSetup.value = hints?.offerSetup ?? null;
}

onMounted(() => {
  void loadData();
  void loadSite();
});

const stats = computed(() =>
  STATS.map(({ statuses, label }) => {
    const value = applications.value.filter((app) => statuses.includes(app.status)).length;
    return { key: label, value, label: tn(label, value) };
  }),
);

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
    unread: t('checkOfferUnread'),
    apply: t('checkOfferApply'),
  };
  const list: Check[] = [
    {
      label: t('offerLists'),
      ok: s.hasList && !s.listStopped,
      proposed: s.listStopped,
      note: s.listStopped ? t('checkListStopped') : undefined,
      action: s.hasList ? t('checkFix') : t('setUp'),
      title: t('checkListsHint'),
      mode: 'list',
    },
    {
      label: t('offerPages'),
      ok: s.hasOffer && !offerSetup.value,
      note: offerSetup.value ? offerNote[offerSetup.value] : undefined,
      action: s.hasOffer ? t('checkFix') : t('setUp'),
      title: t('checkOffersHint'),
      mode: 'offer',
    },
  ];
  if (s.hasList) {
    list.push({
      label: t('appliedMarker'),
      ok: s.hasMarker,
      proposed: markerProposed.value,
      note: markerProposed.value ? t('checkMarkerFound') : s.hasMarker ? undefined : t('checkMarkerLater'),
      action: s.hasMarker ? t('checkFix') : markerProposed.value ? t('check') : t('setUp'),
      title: t('checkMarkerHint'),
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
  if (s.known) await injectContentScript(s.tabId).catch(() => undefined);
  await loadSite();
}

async function withAccess({ domain, access }: Site, action: () => Promise<void>) {
  // Asked before anything is awaited: Chrome shows the prompt only during the click.
  const granted = access ? Promise.resolve(true) : requestHostAccess([domain]);
  busy.value = true;
  error.value = '';
  try {
    if (await granted) await action();
    else error.value = t('noSiteAccess', domain);
  } catch (e) {
    error.value = t('popupCouldNotStart', errorText(e));
  } finally {
    busy.value = false;
  }
}

const turnOnSite = (s: Site) =>
  withAccess(s, async () => {
    await saveLocalPortals(enablePortals(await loadLocalPortals(), [s.domain]));
    await injectContentScript(s.tabId).catch(() => undefined);
    await loadSite();
  });

const setUpSite = (s: Site, mode: PickerMode) =>
  withAccess(s, async () => {
    await openPicker(s.tabId, mode);
    window.close();
  });

async function openOptions(link = '') {
  await browser.tabs.create({ url: `${browser.runtime.getURL('/options.html')}${link}` });
  window.close();
}

const openApplication = (app: Application) => openOptions(applicationLink(app.id));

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
      <button class="ibtn" type="button" :title="t('popupOpenApplications')" @click="openOptions()">
        <AppIcon name="open" />
      </button>
    </header>

    <section class="section">
      <div class="stats">
        <div v-for="stat in stats" :key="stat.key">
          <b>{{ stat.value }}</b>
          <span>{{ stat.label }}</span>
        </div>
      </div>
    </section>

    <PendingList />

    <section v-if="site" class="section">
      <div class="site">
        <b>{{ site.domain }}</b>
        <span class="st" :class="site.state === 'on' ? 'st-offer' : 'st-withdrawn'">
          {{ t(STATE_LABELS[site.state]) }}
        </span>
      </div>
      <div v-if="site.state === 'off'" class="turn-on">
        <span class="muted">{{ t('popupSupported') }}</span>
        <button class="btn sm primary" type="button" :disabled="busy" @click="turnOnSite(site)">
          {{ t('turnOn') }}
        </button>
      </div>
      <ul v-else class="checks">
        <li>
          <span :class="site.access ? 'yes' : 'no'">{{ site.access ? '✓' : '!' }}</span>
          <span class="label">
            {{ t('checkAccess') }}
            <span v-if="!site.access" class="meta">{{ t('checkAccessMissing') }}</span>
          </span>
          <button
            v-if="!site.access"
            class="btn sm primary"
            type="button"
            :title="t('checkAccessHint')"
            :disabled="busy"
            @click="allowSite(site)"
          >
            {{ t('allow') }}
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
          :placeholder="t('popupSearchPlaceholder')"
          :aria-label="t('popupSearchLabel')"
          autocomplete="off"
          @keydown.enter="openFirstHit"
        />
      </label>
      <div v-if="query.trim()" class="hits">
        <button v-for="app in hits" :key="app.id" class="hit" type="button" @click="openApplication(app)">
          <span class="who">
            <b>{{ app.company }}</b>
            <span v-if="mainName(app)" class="meta"> {{ t('asCompany', mainName(app)!) }}</span>
            <span class="meta"> · {{ formatDate(app.appliedAt) }}</span>
          </span>
          <span class="st" :class="`st-${app.status}`">{{ statusLabel(app.status) }}</span>
          <span class="title muted">{{ app.title }}</span>
        </button>
        <p v-if="hits.length === 0" class="muted empty">{{ t('popupNoHits', query.trim()) }}</p>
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

.turn-on {
  display: flex;
  align-items: center;
  gap: 8px;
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
