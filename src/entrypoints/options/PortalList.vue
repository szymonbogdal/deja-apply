<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import {
  keepLocalEntry,
  listPortals,
  setLocalEntry,
  type LocalPortals,
  type PortalRow,
  type PortalSource,
} from '@/lib/config/layers';
import { BUILTIN_PORTALS, coveredByBuiltIn, type PortalEntry } from '@/lib/config/portals';
import {
  hasAllSitesAccess,
  hasHostAccess,
  requestHostAccess,
  revokeHostAccess,
  watchHostAccess,
} from '@/platform/permissions';
import { saveLocalPortals } from '@/platform/storage';
import { useFlash } from './flash';
import PortalEditor from './PortalEditor.vue';

const props = defineProps<{ portals: LocalPortals }>();

const SOURCE_LABELS: Record<PortalSource, string> = {
  'built-in': 'Built-in',
  modified: 'Modified',
  custom: 'Custom',
  disabled: 'Disabled',
};

const rows = computed(() => listPortals(BUILTIN_PORTALS, props.portals));
const editing = ref<string | null | undefined>(undefined);
const confirmRemove = ref<string | null>(null);
const access = ref<Record<string, boolean>>({});
const allSites = ref(false);
const { flash, run } = useFlash(6000);

const needsAccess = (row: PortalRow) => row.source !== 'disabled' && !coveredByBuiltIn(row.domain);

async function refreshAccess() {
  allSites.value = await hasAllSitesAccess();
  const domains = rows.value.filter(needsAccess).map((row) => row.domain);
  const granted = await Promise.all(domains.map(hasHostAccess));
  access.value = Object.fromEntries(domains.map((domain, i) => [domain, granted[i]!]));
}

watch(rows, () => void refreshAccess(), { immediate: true });
onUnmounted(watchHostAccess(() => void refreshAccess()));

const RELOAD_NOTE = 'Open tabs of this site show marks after a reload.';

function save(domain: string, entry: PortalEntry) {
  const isNew = editing.value === null;
  // Asked before anything is awaited: Chrome shows the prompt only during the click.
  const granted =
    isNew && !allSites.value && !coveredByBuiltIn(domain) ? requestHostAccess([domain]) : Promise.resolve(true);
  void run(async () => {
    await saveLocalPortals(setLocalEntry(BUILTIN_PORTALS, props.portals, domain, entry));
    editing.value = undefined;
    if (!(await granted)) return `Saved ${domain}, but without access to the site it gets no marks.`;
    return isNew ? `Added ${domain}. ${RELOAD_NOTE}` : `Saved ${domain}. Open tabs update their marks on their own.`;
  });
}

function withoutEntry(domain: string): LocalPortals {
  const rest = { ...props.portals };
  delete rest[domain];
  return rest;
}

const disable = (domain: string) =>
  run(async () => {
    await saveLocalPortals(setLocalEntry(BUILTIN_PORTALS, props.portals, domain, { disabled: true }));
    return `${domain} is disabled.`;
  });

const useBuiltIn = (domain: string) =>
  run(async () => {
    await saveLocalPortals(withoutEntry(domain));
    return `${domain} uses the built-in config.`;
  });

const keepMine = (domain: string) =>
  run(async () => {
    await saveLocalPortals(keepLocalEntry(BUILTIN_PORTALS, props.portals, domain));
    return `${domain} keeps your config.`;
  });

function remove(domain: string) {
  if (confirmRemove.value !== domain) {
    confirmRemove.value = domain;
    return;
  }
  confirmRemove.value = null;
  void run(async () => {
    await saveLocalPortals(withoutEntry(domain));
    if (!coveredByBuiltIn(domain)) await revokeHostAccess(domain);
    return `Removed ${domain}.`;
  });
}

function grant(domain: string) {
  void run(async () => ((await requestHostAccess([domain])) ? RELOAD_NOTE : undefined));
}
</script>

<template>
  <section>
    <p class="muted small">
      Job boards where offers get marked. Built-in sites come with the extension; edit one to fix it when the site
      changes, or add your own site with CSS selectors.
    </p>
    <p v-if="flash" :class="['small', flash.error ? 'err' : 'ok']">{{ flash.text }}</p>

    <ul class="portals">
      <li v-for="row in rows" :key="row.domain">
        <div class="head">
          <strong>{{ row.domain }}</strong>
          <span :class="['tag', row.source]">{{ SOURCE_LABELS[row.source] }}</span>
          <span class="actions small">
            <button v-if="row.source !== 'disabled'" class="link" type="button" @click="editing = row.domain">
              Edit
            </button>
            <button v-if="row.source === 'built-in'" class="link" type="button" @click="disable(row.domain)">
              Disable
            </button>
            <button v-if="row.source === 'disabled'" class="link" type="button" @click="useBuiltIn(row.domain)">
              Enable
            </button>
            <button v-if="row.source === 'modified'" class="link" type="button" @click="useBuiltIn(row.domain)">
              Use built-in
            </button>
            <button v-if="row.source === 'custom'" class="link danger" type="button" @click="remove(row.domain)">
              {{ confirmRemove === row.domain ? 'Confirm removal' : 'Remove' }}
            </button>
          </span>
        </div>
        <div v-if="row.outdated" class="notice small">
          <span class="warn">
            The built-in config of this site has changed since you
            {{ row.source === 'disabled' ? 'disabled' : 'edited' }}
            it.
          </span>
          <button class="link" type="button" @click="useBuiltIn(row.domain)">Use built-in</button>
          <button class="link" type="button" @click="keepMine(row.domain)">
            {{ row.source === 'disabled' ? 'Keep disabled' : 'Keep mine' }}
          </button>
        </div>
        <div v-if="needsAccess(row) && access[row.domain] === false" class="notice small">
          <span class="warn">No access to this site, so it gets no marks.</span>
          <button class="link" type="button" @click="grant(row.domain)">Allow access</button>
        </div>
        <PortalEditor
          v-if="editing === row.domain"
          :domain="row.domain"
          :entry="row.entry"
          :taken="[]"
          @save="save"
          @cancel="editing = undefined"
        />
      </li>
    </ul>

    <PortalEditor
      v-if="editing === null"
      :taken="rows.map((row) => row.domain)"
      @save="save"
      @cancel="editing = undefined"
    />
    <button v-else class="primary" type="button" @click="editing = null">Add a site</button>
  </section>
</template>

<style scoped>
.portals {
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
}

.portals > li {
  padding: 8px 0;
  border-top: 1px solid var(--border);
}

.head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: baseline;
}

.actions {
  display: flex;
  gap: 12px;
  margin-left: auto;
}

.notice {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 4px;
}

.tag.modified,
.tag.custom {
  border-color: var(--accent);
  color: var(--accent);
}

.tag.disabled {
  border-style: dashed;
}
</style>
