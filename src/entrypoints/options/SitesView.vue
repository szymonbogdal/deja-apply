<script setup lang="ts">
import { computed, ref } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import {
  enablePortals,
  keepLocalEntry,
  listPortals,
  setLocalEntry,
  type LocalPortals,
  type PortalRow,
  type PortalSource,
} from '@/lib/config/layers';
import { BUILTIN_PORTALS, type PortalEntry } from '@/lib/config/portals';
import { requestHostAccess, revokeHostAccess } from '@/platform/permissions';
import { t, type MessageKey } from '@/platform/i18n';
import { saveLocalPortals } from '@/platform/storage';
import AllSitesAccess from './sites/AllSitesAccess.vue';
import { portalFeatures } from './sites/features';
import PortalEditor from './sites/PortalEditor.vue';
import { useSiteAccess } from './sites/site-access';
import { run, type Change } from './toast';
import PopMenu from './ui/PopMenu.vue';
import SidePanel from './ui/SidePanel.vue';

const props = defineProps<{ portals: LocalPortals }>();

const SOURCE_LABELS: Record<PortalSource, MessageKey> = {
  'built-in': 'sourceBuiltIn',
  modified: 'sourceModified',
  custom: 'sourceCustom',
  disabled: 'sourceBuiltIn',
};

const rows = computed(() => listPortals(BUILTIN_PORTALS, props.portals));
/** A domain, `null` for a new site, `undefined` when nothing is edited. */
const editing = ref<string | null | undefined>(undefined);
const { allSites, access } = useSiteAccess(() => rows.value.map((row) => row.domain));

const editedRow = computed(() => rows.value.find((row) => row.domain === editing.value));

const isOn = (row: PortalRow) => row.source !== 'disabled' && access.value[row.domain] === true;
const lockedOn = (row: PortalRow) => allSites.value && isOn(row);

const RELOAD_NOTE = t('reloadNote');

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

/** Undoing a change that took away access asks for it again, before anything is awaited. */
async function revokingAccess(domain: string, changed: Change): Promise<Change> {
  if (allSites.value) return changed;
  await revokeHostAccess(domain);
  return {
    ...changed,
    undo: async () => {
      const granted = requestHostAccess([domain]);
      await changed.undo!();
      await granted;
    },
  };
}

function save(domain: string, entry: PortalEntry) {
  const isNew = editing.value === null;
  const granted = isNew && !allSites.value ? requestHostAccess([domain]) : Promise.resolve(true);
  void run(async () => {
    const saved = await change(setLocalEntry(BUILTIN_PORTALS, props.portals, domain, entry), '');
    editing.value = undefined;
    let text = isNew ? `${t('wizardDomainAdded', domain)} ${RELOAD_NOTE}` : t('siteSaved', domain);
    if (!(await granted)) text = t('siteSavedNoAccess', domain);
    return { ...saved, text };
  });
}

function turnOn({ domain, source }: PortalRow) {
  const granted = access.value[domain] ? Promise.resolve(true) : requestHostAccess([domain]);
  void run(async () => {
    if (!(await granted)) return t('popupNoAccess', domain);
    if (source === 'disabled') await saveLocalPortals(enablePortals(props.portals, [domain]));
    return `${t('siteEnabled', domain)} ${RELOAD_NOTE}`;
  });
}

const turnOff = ({ domain }: PortalRow) =>
  run(async () =>
    revokingAccess(
      domain,
      await change(
        setLocalEntry(BUILTIN_PORTALS, props.portals, domain, { disabled: true }),
        t('siteDisabled', domain),
      ),
    ),
  );

const toggle = (row: PortalRow) => (isOn(row) ? void turnOff(row) : turnOn(row));

const useBuiltIn = (domain: string) => run(() => change(withoutEntry(domain), t('siteUsesBuiltIn', domain)));

const keepMine = (domain: string) =>
  run(() => change(keepLocalEntry(BUILTIN_PORTALS, props.portals, domain), t('siteKeepsYours', domain)));

const remove = (domain: string) =>
  run(async () => revokingAccess(domain, await change(withoutEntry(domain), t('siteRemoved', domain))));

const grant = (domain: string) => run(async () => ((await requestHostAccess([domain])) ? RELOAD_NOTE : undefined));

const openSite = (domain: string) => window.open(`https://${domain}`, '_blank', 'noopener');
</script>

<template>
  <header class="head">
    <h1>{{ t('navSites') }}</h1>
    <button class="btn primary add" type="button" @click="editing = null">{{ t('addSite') }}</button>
  </header>

  <AllSitesAccess :portals="portals" />

  <div class="table">
    <div class="line head-line">
      <span>{{ t('site') }}</span>
      <span>{{ t('checkLists') }}</span>
      <span>{{ t('checkOffers') }}</span>
      <span>{{ t('appliedMarker') }}</span>
      <span></span>
    </div>
    <div v-for="row in rows" :key="row.domain" class="site" :class="{ off: !isOn(row) }">
      <div class="line">
        <span class="domain">
          <input
            v-if="row.source !== 'custom'"
            class="switch"
            type="checkbox"
            role="switch"
            :checked="isOn(row)"
            :disabled="lockedOn(row)"
            :title="lockedOn(row) ? t('siteOnAllSites') : undefined"
            :aria-label="row.domain"
            @click.prevent="toggle(row)"
          />
          <span v-else class="switch-gap"></span>
          <b>{{ row.domain }}</b>
          <span class="tag">{{ t(SOURCE_LABELS[row.source]) }}</span>
        </span>
        <span class="cap" :class="{ off: !portalFeatures(row.entry).lists }">
          <i></i>{{ portalFeatures(row.entry).lists ? t('capMarked') : t('siteNotSetUp') }}
        </span>
        <span class="cap" :class="{ off: !portalFeatures(row.entry).pages }">
          <i></i>{{ portalFeatures(row.entry).pages ? t('capRead') : t('siteNotSetUp') }}
        </span>
        <span v-if="portalFeatures(row.entry).marker === null" class="muted">—</span>
        <span v-else class="cap" :class="{ off: !portalFeatures(row.entry).marker }">
          <i></i>{{ portalFeatures(row.entry).marker ? t('capSaved') : t('siteNotSetUp') }}
        </span>
        <PopMenu>
          <template #trigger="{ toggle: toggleMenu }">
            <button class="ibtn" type="button" :aria-label="t('siteActions', row.domain)" @click="toggleMenu">
              <AppIcon name="more" />
            </button>
          </template>
          <button type="button" role="menuitem" @click="openSite(row.domain)">{{ t('openSite') }}</button>
          <button v-if="row.source !== 'disabled'" type="button" role="menuitem" @click="editing = row.domain">
            {{ t('editConfig') }}
          </button>
          <button v-if="row.source === 'modified'" type="button" role="menuitem" @click="useBuiltIn(row.domain)">
            {{ t('useBuiltIn') }}
          </button>
          <button
            v-if="row.source === 'custom'"
            class="danger"
            type="button"
            role="menuitem"
            @click="remove(row.domain)"
          >
            {{ t('remove') }}
          </button>
        </PopMenu>
      </div>
      <div v-if="row.outdated" class="notice">
        <span class="warn">
          {{ row.source === 'disabled' ? t('outdatedDisabled') : t('outdatedEdited') }}
        </span>
        <button class="btn sm" type="button" @click="useBuiltIn(row.domain)">{{ t('useBuiltIn') }}</button>
        <button class="btn sm quiet" type="button" @click="keepMine(row.domain)">
          {{ row.source === 'disabled' ? t('keepDisabled') : t('keepMine') }}
        </button>
      </div>
      <div v-if="row.source === 'custom' && access[row.domain] === false" class="notice">
        <span class="warn">{{ t('siteNoAccessNote') }}</span>
        <button class="btn sm" type="button" @click="grant(row.domain)">{{ t('allowAccess') }}</button>
      </div>
    </div>
  </div>
  <p class="meta">{{ t('sitesHint') }}</p>

  <SidePanel v-if="editing !== undefined" :label="t('siteConfig')" @close="editing = undefined">
    <template #header>
      <h2 class="panel-title">{{ editing === null ? t('addSite') : editing }}</h2>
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

.site.off .domain b {
  color: var(--muted);
}

.domain {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.switch,
.switch-gap {
  flex: none;
  width: 30px;
  height: 18px;
}

.switch {
  position: relative;
  border-radius: 9px;
  background: var(--line);
  appearance: none;
  cursor: pointer;
  transition: background 0.15s;
}

.switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 0.15s;
}

.switch:checked {
  background: var(--accent);
}

.switch:checked::after {
  transform: translateX(12px);
}

.switch:disabled {
  opacity: 0.6;
  cursor: default;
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
