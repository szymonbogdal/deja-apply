<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import {
  keepLocalEntry,
  listPortals,
  setLocalEntry,
  type LocalPortals,
  type PortalRow,
  type PortalSource,
} from '@/lib/config/layers';
import { BUILTIN_PORTALS, coveredByBuiltIn, listSelectors, type PortalEntry } from '@/lib/config/portals';
import {
  hasAllSitesAccess,
  hasHostAccess,
  requestHostAccess,
  revokeHostAccess,
  watchHostAccess,
} from '@/platform/permissions';
import { saveLocalPortals } from '@/platform/storage';
import AllSitesAccess from './sites/AllSitesAccess.vue';
import PortalEditor from './sites/PortalEditor.vue';
import { run, type Change } from './toast';
import PopMenu from './ui/PopMenu.vue';
import SidePanel from './ui/SidePanel.vue';

const props = defineProps<{ portals: LocalPortals }>();

const SOURCE_LABELS: Record<PortalSource, string> = {
  'built-in': 'Built-in',
  modified: 'Modified',
  custom: 'Custom',
  disabled: 'Disabled',
};

const rows = computed(() => listPortals(BUILTIN_PORTALS, props.portals));
/** A domain, `null` for a new site, `undefined` when nothing is edited. */
const editing = ref<string | null | undefined>(undefined);
const access = ref<Record<string, boolean>>({});
const allSites = ref(false);

const editedRow = computed(() => rows.value.find((row) => row.domain === editing.value));

const needsAccess = (row: PortalRow) => row.source !== 'disabled' && !coveredByBuiltIn(row.domain);

async function refreshAccess() {
  allSites.value = await hasAllSitesAccess();
  const domains = rows.value.filter(needsAccess).map((row) => row.domain);
  const granted = await Promise.all(domains.map(hasHostAccess));
  access.value = Object.fromEntries(domains.map((domain, i) => [domain, granted[i]!]));
}

watch(rows, () => void refreshAccess(), { immediate: true });
onUnmounted(watchHostAccess(() => void refreshAccess()));

interface Capabilities {
  lists: boolean;
  pages: boolean;
  marker: boolean | null;
}

function capabilities({ entry }: PortalRow): Capabilities {
  const list = listSelectors(entry);
  return { lists: !!list, pages: !!entry.offer, marker: list ? !!list.applied : null };
}

const RELOAD_NOTE = 'Open tabs of this site show marks after a reload.';

async function change(portals: LocalPortals, text: string): Promise<Change> {
  const before = props.portals;
  await saveLocalPortals(portals);
  return { text, undo: () => saveLocalPortals(before) };
}

function withoutEntry(domain: string): LocalPortals {
  const rest = { ...props.portals };
  delete rest[domain];
  return rest;
}

function save(domain: string, entry: PortalEntry) {
  const isNew = editing.value === null;
  const granted =
    isNew && !allSites.value && !coveredByBuiltIn(domain) ? requestHostAccess([domain]) : Promise.resolve(true);
  void run(async () => {
    const saved = await change(setLocalEntry(BUILTIN_PORTALS, props.portals, domain, entry), '');
    editing.value = undefined;
    let text = isNew ? `Added ${domain}. ${RELOAD_NOTE}` : `Saved ${domain}. Open tabs update on their own.`;
    if (!(await granted)) text = `Saved ${domain}, but without access to the site it gets no marks.`;
    return { ...saved, text };
  });
}

const disable = (domain: string) =>
  run(() =>
    change(setLocalEntry(BUILTIN_PORTALS, props.portals, domain, { disabled: true }), `${domain} is disabled.`),
  );

const enable = (domain: string) => run(() => change(withoutEntry(domain), `${domain} is enabled.`));

const useBuiltIn = (domain: string) => run(() => change(withoutEntry(domain), `${domain} uses the built-in config.`));

const keepMine = (domain: string) =>
  run(() => change(keepLocalEntry(BUILTIN_PORTALS, props.portals, domain), `${domain} keeps your config.`));

function remove(domain: string) {
  void run(async () => {
    const removed = await change(withoutEntry(domain), `Removed ${domain}.`);
    if (coveredByBuiltIn(domain)) return removed;
    await revokeHostAccess(domain);
    return {
      ...removed,
      undo: async () => {
        const granted = requestHostAccess([domain]);
        await removed.undo!();
        await granted;
      },
    };
  });
}

const grant = (domain: string) => run(async () => ((await requestHostAccess([domain])) ? RELOAD_NOTE : undefined));

const openSite = (domain: string) => window.open(`https://${domain}`, '_blank', 'noopener');
</script>

<template>
  <header class="head">
    <h1>Sites</h1>
    <button class="btn primary add" type="button" @click="editing = null">Add a site</button>
  </header>

  <AllSitesAccess />

  <div class="table">
    <div class="line head-line">
      <span>Site</span>
      <span>Offer lists</span>
      <span>Offer pages</span>
      <span>“Applied” marker</span>
      <span></span>
    </div>
    <div v-for="row in rows" :key="row.domain" class="site" :class="{ disabled: row.source === 'disabled' }">
      <div class="line">
        <span class="domain">
          <b>{{ row.domain }}</b>
          <span class="tag">{{ SOURCE_LABELS[row.source] }}</span>
        </span>
        <template v-if="row.source === 'disabled'">
          <span class="cap off"><i></i>Disabled</span>
          <span></span>
          <span></span>
        </template>
        <template v-else>
          <span class="cap" :class="{ off: !capabilities(row).lists }">
            <i></i>{{ capabilities(row).lists ? 'Marked' : 'Not set up' }}
          </span>
          <span class="cap" :class="{ off: !capabilities(row).pages }">
            <i></i>{{ capabilities(row).pages ? 'Read' : 'Not set up' }}
          </span>
          <span v-if="capabilities(row).marker === null" class="muted">—</span>
          <span v-else class="cap" :class="{ off: !capabilities(row).marker }">
            <i></i>{{ capabilities(row).marker ? 'Saved on its own' : 'Not set up' }}
          </span>
        </template>
        <PopMenu>
          <template #trigger="{ toggle }">
            <button class="ibtn" type="button" :aria-label="`Actions for ${row.domain}`" @click="toggle">
              <AppIcon name="more" />
            </button>
          </template>
          <button type="button" role="menuitem" @click="openSite(row.domain)">Open the site</button>
          <button v-if="row.source !== 'disabled'" type="button" role="menuitem" @click="editing = row.domain">
            Edit config
          </button>
          <button v-if="row.source === 'built-in'" type="button" role="menuitem" @click="disable(row.domain)">
            Disable
          </button>
          <button v-if="row.source === 'disabled'" type="button" role="menuitem" @click="enable(row.domain)">
            Enable
          </button>
          <button v-if="row.source === 'modified'" type="button" role="menuitem" @click="useBuiltIn(row.domain)">
            Use built-in
          </button>
          <button
            v-if="row.source === 'custom'"
            class="danger"
            type="button"
            role="menuitem"
            @click="remove(row.domain)"
          >
            Remove
          </button>
        </PopMenu>
      </div>
      <div v-if="row.outdated" class="notice">
        <span class="warn">
          The built-in config of this site has changed since you
          {{ row.source === 'disabled' ? 'disabled' : 'edited' }} it.
        </span>
        <button class="btn sm" type="button" @click="useBuiltIn(row.domain)">Use built-in</button>
        <button class="btn sm quiet" type="button" @click="keepMine(row.domain)">
          {{ row.source === 'disabled' ? 'Keep disabled' : 'Keep mine' }}
        </button>
      </div>
      <div v-if="needsAccess(row) && access[row.domain] === false" class="notice">
        <span class="warn">No access to this site, so it gets no marks.</span>
        <button class="btn sm" type="button" @click="grant(row.domain)">Allow access</button>
      </div>
    </div>
  </div>
  <p class="meta">Open a site and use the DejaApply menu to set up what is missing there.</p>

  <SidePanel v-if="editing !== undefined" label="Site config" @close="editing = undefined">
    <template #header>
      <h2 class="panel-title">{{ editing === null ? 'Add a site' : editing }}</h2>
    </template>
    <PortalEditor
      v-if="editing === null"
      :taken="rows.map((row) => row.domain)"
      @save="save"
      @cancel="editing = undefined"
    />
    <PortalEditor
      v-else-if="editedRow"
      :domain="editedRow.domain"
      :entry="editedRow.entry"
      :taken="[]"
      @save="save"
      @cancel="editing = undefined"
    />
  </SidePanel>
</template>

<style scoped>
.add {
  margin-left: auto;
}

.table {
  margin-top: 14px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

.line {
  display: grid;
  grid-template-columns: minmax(160px, 1.3fr) repeat(3, minmax(110px, 0.7fr)) 26px;
  gap: 12px;
  align-items: center;
  padding: 10px 14px;
}

.head-line {
  background: var(--surface-2);
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
}

.site {
  border-top: 1px solid var(--line);
}

.site.disabled .domain b {
  color: var(--muted);
}

.domain {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.cap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
}

.cap i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--m-same);
}

.cap.off {
  color: var(--muted);
}

.cap.off i {
  border: 1.5px solid var(--muted);
  background: transparent;
}

.notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 0 14px 10px;
  font-size: 12.5px;
}

.panel-title {
  margin: 0;
  font-size: 16px;
}

p.meta {
  margin: 10px 0 0;
}
</style>
