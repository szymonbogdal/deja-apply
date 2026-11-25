<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import AliasList from './AliasList.vue';
import ApplicationList from './ApplicationList.vue';
import BackupPanel from './BackupPanel.vue';
import { useStoredData } from './data';
import PortalList from './PortalList.vue';
import SettingsForm from './SettingsForm.vue';

const TABS = {
  applications: 'Applications',
  aliases: 'Company aliases',
  sites: 'Sites',
  settings: 'Settings',
  backup: 'Backup',
} as const;

type Tab = keyof typeof TABS;

const tabFromHash = (): Tab => {
  const hash = location.hash.slice(1);
  return hash in TABS ? (hash as Tab) : 'applications';
};

const tab = ref<Tab>(tabFromHash());
const onHashChange = () => (tab.value = tabFromHash());
window.addEventListener('hashchange', onHashChange);
onUnmounted(() => window.removeEventListener('hashchange', onHashChange));

const { applications, aliases, settings, portals } = useStoredData();
</script>

<template>
  <main>
    <header>
      <h1>DejaApply</h1>
      <nav>
        <a v-for="(label, id) in TABS" :key="id" :href="`#${id}`" :class="{ active: tab === id }">{{ label }}</a>
      </nav>
    </header>
    <ApplicationList v-if="tab === 'applications'" :applications="applications" />
    <AliasList v-else-if="tab === 'aliases'" :aliases="aliases" />
    <PortalList v-else-if="tab === 'sites'" :portals="portals" />
    <SettingsForm v-else-if="tab === 'settings' && settings" :settings="settings" />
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
