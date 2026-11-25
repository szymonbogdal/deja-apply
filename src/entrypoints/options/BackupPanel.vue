<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import { isDisabled, planPortalImport, type LocalPortals, type PortalImport } from '@/lib/config/layers';
import { BUILTIN_PORTALS, coveredByBuiltIn } from '@/lib/config/portals';
import { today } from '@/lib/dates';
import { exportBackup, importBackup, parseBackup, type Backup } from '@/lib/db/backup';
import { requestHostAccess } from '@/platform/permissions';
import { loadSettings, saveLocalPortals, saveSettings } from '@/platform/storage';
import { db } from './data';
import { errorText, useFlash } from './flash';

const props = defineProps<{ portals: LocalPortals }>();

interface PendingImport {
  fileName: string;
  backup: Backup;
  warnings: string[];
  sites: PortalImport[];
}

const pending = shallowRef<PendingImport | null>(null);
const mode = ref<'merge' | 'replace'>('merge');
const withSettings = ref(false);
const selectedSites = ref<string[]>([]);

function siteLabel({ entry, kind }: PortalImport): string {
  if (kind === 'new') return 'new site';
  if (kind === 'replaces-yours') return 'replaces your config';
  return isDisabled(entry) ? 'disables the built-in site' : 'replaces the built-in config';
}
const confirmReplace = ref(false);
const { flash, show, run } = useFlash(6000);

function download(fileName: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const exportFile = () =>
  run(async () => {
    const backup = await exportBackup(db, await loadSettings(), props.portals);
    download(`deja-apply-${today()}.json`, JSON.stringify(backup, null, 2));
    return `Exported ${backup.applications.length} applications and ${backup.companyAliases.length} company aliases.`;
  });

async function pickFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  cancel();
  if (!file) return;
  try {
    const { backup, warnings } = parseBackup(JSON.parse(await file.text()));
    const sites = planPortalImport(BUILTIN_PORTALS, props.portals, backup.portalConfig ?? {});
    pending.value = { fileName: file.name, backup, warnings, sites };
    selectedSites.value = sites.filter((site) => site.kind === 'new').map((site) => site.domain);
    flash.value = null;
  } catch (error) {
    show(`Cannot read ${file.name}: ${errorText(error)}`, true);
  }
}

function cancel() {
  pending.value = null;
  mode.value = 'merge';
  withSettings.value = false;
  selectedSites.value = [];
  confirmReplace.value = false;
}

async function importFile() {
  if (!pending.value) return;
  if (mode.value === 'replace' && !confirmReplace.value) {
    confirmReplace.value = true;
    return;
  }
  const { backup, sites } = pending.value;
  const restoreSettings = withSettings.value && backup.settings;
  const chosen = sites.filter((site) => selectedSites.value.includes(site.domain));
  const needAccess = chosen
    .filter((site) => !isDisabled(site.entry) && !coveredByBuiltIn(site.domain))
    .map((site) => site.domain);
  const granted = needAccess.length > 0 ? requestHostAccess(needAccess) : Promise.resolve(true);
  const imported = await run(async () => {
    const result = await importBackup(db, backup, mode.value);
    if (restoreSettings) await saveSettings(restoreSettings);
    if (chosen.length > 0) {
      await saveLocalPortals({
        ...props.portals,
        ...Object.fromEntries(chosen.map((site) => [site.domain, site.entry])),
      });
    }
    const notes = [
      `Imported ${result.added} new and ${result.updated} updated applications, ${result.aliases} company aliases.`,
      restoreSettings ? 'Settings restored.' : '',
      chosen.length > 0 ? `${chosen.length} site configs imported.` : '',
      (await granted) ? '' : 'Without access to the new sites they get no marks: allow it on the Sites tab.',
    ];
    return notes.filter(Boolean).join(' ');
  });
  if (imported) cancel();
}
</script>

<template>
  <section>
    <p class="muted small">
      Your data is stored only in this browser and is lost when the extension is removed. Export a backup now and then,
      e.g. to a cloud folder.
    </p>
    <div class="row">
      <button class="primary" type="button" @click="exportFile">Export backup</button>
      <label class="file">
        <input type="file" accept="application/json,.json" @change="pickFile" />
        <span>Import backup…</span>
      </label>
    </div>

    <div v-if="pending" class="box preview">
      <p>
        <strong>{{ pending.fileName }}</strong>: {{ pending.backup.applications.length }} applications,
        {{ pending.backup.companyAliases.length }} company aliases
        <span v-if="pending.backup.exportedAt" class="muted">
          (exported {{ pending.backup.exportedAt.slice(0, 10) }})
        </span>
      </p>
      <details v-if="pending.warnings.length" class="warn small">
        <summary>{{ pending.warnings.length }} problems found; those records are fixed or skipped</summary>
        <ul>
          <li v-for="warning in pending.warnings" :key="warning">{{ warning }}</li>
        </ul>
      </details>
      <label class="check">
        <input v-model="mode" type="radio" value="merge" @change="confirmReplace = false" />
        Merge with the current data (the newer version of each application wins)
      </label>
      <label class="check">
        <input v-model="mode" type="radio" value="replace" />
        Replace all current applications and aliases
      </label>
      <label v-if="pending.backup.settings" class="check">
        <input v-model="withSettings" type="checkbox" />
        Also restore settings from the file
      </label>
      <fieldset v-if="pending.sites.length" class="sites">
        <legend>Site configs from the file</legend>
        <label v-for="site in pending.sites" :key="site.domain" class="check">
          <input v-model="selectedSites" type="checkbox" :value="site.domain" />
          {{ site.domain }} <span class="muted">({{ siteLabel(site) }})</span>
        </label>
      </fieldset>
      <div class="row">
        <button :class="['primary', { danger: confirmReplace }]" type="button" @click="importFile">
          {{ confirmReplace ? 'Delete current data and import' : 'Import' }}
        </button>
        <button type="button" @click="cancel">Cancel</button>
      </div>
    </div>

    <p v-if="flash" :class="['small', flash.error ? 'err' : 'ok']">{{ flash.text }}</p>
  </section>
</template>

<style scoped>
.file {
  position: relative;
  padding: 5px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-soft);
  cursor: pointer;
}

.file:hover {
  border-color: var(--muted);
}

.file:focus-within {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.file input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.preview {
  margin-top: 12px;
}

.preview p {
  margin: 0 0 8px;
}

.sites {
  margin: 8px 0;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 6px;
}

.preview ul {
  margin: 4px 0;
  padding-left: 18px;
}
</style>
