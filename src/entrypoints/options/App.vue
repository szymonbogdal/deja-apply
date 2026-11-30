<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import AliasList from './AliasList.vue';
import AllSitesAccess from './AllSitesAccess.vue';
import ApplicationList from './ApplicationList.vue';
import BackupPanel from './BackupPanel.vue';
import { useStoredData } from './data';
import PortalList from './PortalList.vue';
import WelcomePage from './WelcomePage.vue';

const TABS = {
  applications: 'Applications',
  aliases: 'Company aliases',
  sites: 'Sites',
  backup: 'Backup',
} as const;

type Tab = keyof typeof TABS | 'welcome';

function readHash(): { tab: Tab; id?: string } {
  const [tab = '', id] = location.hash.slice(1).split('/');
  if (tab === 'welcome') return { tab };
  return tab in TABS ? { tab: tab as Tab, id: id ? decodeURIComponent(id) : undefined } : { tab: 'applications' };
}

const tab = ref<Tab>(readHash().tab);
const focusId = ref(readHash().id);
const onHashChange = () => ({ tab: tab.value, id: focusId.value } = readHash());
window.addEventListener('hashchange', onHashChange);
onUnmounted(() => window.removeEventListener('hashchange', onHashChange));

const { applications, aliases, portals } = useStoredData();
</script>

<template>
  <main>
    <header>
      <h1>DejaApply</h1>
      <nav>
        <a v-for="(label, id) in TABS" :key="id" :href="`#${id}`" :class="{ active: tab === id }">{{ label }}</a>
      </nav>
    </header>
    <WelcomePage v-if="tab === 'welcome'" />
    <ApplicationList v-else-if="tab === 'applications'" :applications="applications" :focus-id="focusId" />
    <AliasList v-else-if="tab === 'aliases'" :aliases="aliases" />
    <template v-else-if="tab === 'sites'">
      <AllSitesAccess />
      <PortalList :portals="portals" />
    </template>
    <BackupPanel v-else-if="tab === 'backup'" :portals="portals" />
  </main>
</template>

<style scoped>
main {
  max-width: 880px;
  margin: 0 auto;
  padding: 24px 16px 48px;
}

header {
  margin-bottom: 16px;
}

nav {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  border-bottom: 1px solid var(--border);
}

nav a {
  padding: 6px 12px;
  border-bottom: 2px solid transparent;
  color: var(--muted);
  text-decoration: none;
}

nav a:hover {
  color: var(--fg);
}

nav a.active {
  border-bottom-color: var(--accent);
  color: var(--fg);
  font-weight: 600;
}
</style>
