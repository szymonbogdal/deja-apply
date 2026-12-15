<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import type { IconName } from '@/components/icons';
import { mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS } from '@/lib/config/portals';
import { IN_PROGRESS } from '@/lib/matching/types';
import { formatDay, t } from '@/platform/i18n';
import { loadLastExport } from '@/platform/storage';
import ApplicationsView from './ApplicationsView.vue';
import BackupView from './BackupView.vue';
import CompaniesView from './CompaniesView.vue';
import { useStoredData } from './data';
import { useSiteAccess } from './sites/site-access';
import SitesView from './SitesView.vue';
import ToastBar from './ui/ToastBar.vue';
import WelcomeView from './WelcomeView.vue';

const VIEWS = {
  applications: { label: t('navApplications'), icon: 'list' },
  companies: { label: t('navCompanies'), icon: 'building' },
  sites: { label: t('navSites'), icon: 'globe' },
  backup: { label: t('navBackup'), icon: 'box' },
} satisfies Record<string, { label: string; icon: IconName }>;

type View = keyof typeof VIEWS | 'welcome';

function readHash(): { view: View; id?: string } {
  const [view = '', id] = location.hash.slice(1).split('/');
  if (view === 'welcome') return { view };
  if (!(view in VIEWS)) return { view: 'applications' };
  return { view: view as View, id: id ? decodeURIComponent(id) : undefined };
}

const view = ref<View>(readHash().view);
const focusId = ref(readHash().id);
const onHashChange = () => ({ view: view.value, id: focusId.value } = readHash());
window.addEventListener('hashchange', onHashChange);
onUnmounted(() => window.removeEventListener('hashchange', onHashChange));

const { applications, aliases, portals, companies, companyIndex, loaded } = useStoredData();

const portalDomains = computed(() => Object.keys(mergePortals(BUILTIN_PORTALS, portals.value)));
const { access } = useSiteAccess(() => portalDomains.value);

const lastExport = ref<string | null>(null);
const reloadLastExport = async () => (lastExport.value = await loadLastExport());
onMounted(reloadLastExport);

const counts = computed<Record<keyof typeof VIEWS, number | null>>(() => ({
  applications: applications.value.filter((app) => IN_PROGRESS.includes(app.status)).length,
  companies: companies.value.length,
  sites: portalDomains.value.filter((domain) => access.value[domain]).length,
  backup: null,
}));
</script>

<template>
  <div class="layout">
    <nav class="side" aria-label="DejaApply">
      <div class="brand">
        <span class="logo"><AppIcon name="logo" /></span>
        DejaApply
      </div>
      <a
        v-for="(item, id) in VIEWS"
        :key="id"
        :href="`#${id}`"
        :class="{ on: view === id }"
        :aria-current="view === id ? 'page' : undefined"
      >
        <AppIcon :name="item.icon" />
        {{ item.label }}
        <span class="n">{{ counts[id] }}</span>
      </a>
      <div class="grow"></div>
      <div class="foot">
        {{ t('navFooter', lastExport ? formatDay(lastExport) : t('never')) }}
        <a href="#backup">{{ t('exportNow') }}</a>
      </div>
    </nav>

    <main class="main">
      <WelcomeView v-if="view === 'welcome'" :portals="portals" />
      <ApplicationsView
        v-else-if="view === 'applications'"
        :applications="applications"
        :aliases="aliases"
        :companies="companies"
        :company-index="companyIndex"
        :focus-id="focusId"
        :loaded="loaded"
      />
      <CompaniesView
        v-else-if="view === 'companies'"
        :companies="companies"
        :company-index="companyIndex"
        :focus-key="focusId"
        :loaded="loaded"
      />
      <SitesView v-else-if="view === 'sites'" :portals="portals" />
      <BackupView
        v-else-if="view === 'backup'"
        :portals="portals"
        :applications="applications.length"
        :aliases="aliases.length"
        :last-export="lastExport"
        @exported="reloadLastExport"
      />
    </main>
  </div>
  <ToastBar />
</template>

<style>
.main .head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 12px;
  margin-bottom: 14px;
}

.main .head h1 {
  margin: 0;
  font-size: 20px;
  letter-spacing: -0.01em;
}

.main > .toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.main > .toolbar .search {
  flex: 1;
  min-width: 220px;
  max-width: 340px;
}

.main > .banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

.main > .empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 40px 0;
}
</style>

<style scoped>
.layout {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  min-height: 100vh;
}

.side {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  height: 100vh;
  padding: 16px 10px;
  border-right: 1px solid var(--line);
  background: var(--surface);
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 8px 16px;
  font-size: 14px;
  font-weight: 700;
}

.side a:not(.foot a) {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  color: var(--muted);
  text-decoration: none;
}

.side a:not(.foot a):hover {
  background: var(--surface-2);
  color: var(--fg);
}

.side a.on {
  background: color-mix(in srgb, var(--accent) 12%, var(--surface));
  color: var(--fg);
  font-weight: 600;
}

.side a svg {
  width: 16px;
  height: 16px;
}

.n {
  margin-left: auto;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.grow {
  flex: 1;
}

.foot {
  padding: 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--muted);
  font-size: 12px;
}

.main {
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px 28px 64px;
}

@media (max-width: 760px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .side {
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
    height: auto;
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }

  .brand,
  .grow,
  .foot {
    display: none;
  }

  .main {
    padding: 16px;
  }
}
</style>
