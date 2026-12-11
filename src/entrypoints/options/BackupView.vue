<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import { errorText } from '@/components/error-text';
import { statusLabel } from '@/components/match-text';
import { isDisabled, planPortalImport, type LocalPortals, type PortalImport } from '@/lib/config/layers';
import { BUILTIN_PORTALS } from '@/lib/config/portals';
import { today } from '@/lib/dates';
import { BackupError, exportBackup, importBackup, parseBackup, type Backup, type BackupWarning } from '@/lib/db/backup';
import { formatDay, t, tn, type MessageKey } from '@/platform/i18n';
import { requestHostAccess } from '@/platform/permissions';
import { saveLastExport, saveLocalPortals } from '@/platform/storage';
import { db } from './data';
import { run, showToast } from './toast';
import { MessageText } from './ui/message-text';

const props = defineProps<{
  portals: LocalPortals;
  applications: number;
  aliases: number;
  lastExport: string | null;
}>();
const emit = defineEmits<{ exported: [] }>();

interface PendingImport {
  fileName: string;
  backup: Backup;
  warnings: BackupWarning[];
  sites: PortalImport[];
}

const WARNINGS: Record<BackupWarning['problem'], MessageKey> = {
  'not-object': 'backupWarningNotObject',
  'no-name': 'backupWarningNoName',
  'no-status': 'backupWarningNoStatus',
  'unknown-status': 'backupWarningUnknownStatus',
  'no-date': 'backupWarningNoDate',
  'invalid-date': 'backupWarningInvalidDate',
  'invalid-alias': 'backupWarningInvalidAlias',
  'site-config': 'backupWarningSiteConfig',
};

function warningText(warning: BackupWarning): string {
  if (warning.problem === 'site-config') return t(WARNINGS[warning.problem], warning.error);
  return t(WARNINGS[warning.problem], warning.record, warning.value ?? '', statusLabel('applied'));
}

const pending = shallowRef<PendingImport | null>(null);
const mode = ref<'merge' | 'replace'>('merge');
const selectedSites = ref<string[]>([]);
const confirmReplace = ref(false);
const dragging = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);

function siteLabel({ entry, kind }: PortalImport): string {
  if (kind === 'new') return t('importNewSite');
  if (kind === 'replaces-yours') return t('importReplacesYours');
  return isDisabled(entry) ? t('importDisablesBuiltIn') : t('importReplacesBuiltIn');
}

function backupErrorText(error: unknown): string {
  if (!(error instanceof BackupError)) return errorText(error);
  switch (error.problem) {
    case 'not-backup':
      return t('backupNotBackup');
    case 'unsupported-version':
      return t('backupUnsupportedVersion', String(error.version));
    case 'no-applications':
      return t('backupNoApplications');
  }
}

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
    const backup = await exportBackup(db, props.portals);
    download(`deja-apply-${today()}.json`, JSON.stringify(backup, null, 2));
    await saveLastExport(backup.exportedAt);
    emit('exported');
    return tn('exported', backup.applications.length, backup.companyAliases.length);
  });

async function readFile(file: File | undefined) {
  cancel();
  if (!file) return;
  try {
    const { backup, warnings } = parseBackup(JSON.parse(await file.text()));
    const sites = planPortalImport(BUILTIN_PORTALS, props.portals, backup.portalConfig ?? {});
    pending.value = { fileName: file.name, backup, warnings, sites };
    selectedSites.value = sites.filter((site) => site.kind === 'new').map((site) => site.domain);
  } catch (error) {
    showToast(t('cannotReadFile', file.name, backupErrorText(error)), { error: true });
  }
}

function pickFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  void readFile(file);
}

function drop(event: DragEvent) {
  dragging.value = false;
  void readFile(event.dataTransfer?.files[0]);
}

function cancel() {
  pending.value = null;
  mode.value = 'merge';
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
  const chosen = sites.filter((site) => selectedSites.value.includes(site.domain));
  const needAccess = chosen.filter((site) => !isDisabled(site.entry)).map((site) => site.domain);
  const granted = needAccess.length > 0 ? requestHostAccess(needAccess) : Promise.resolve(true);
  const imported = await run(async () => {
    const result = await importBackup(db, backup, mode.value);
    if (chosen.length > 0) {
      await saveLocalPortals({
        ...props.portals,
        ...Object.fromEntries(chosen.map((site) => [site.domain, site.entry])),
      });
    }
    const notes = [
      tn('imported', result.added + result.updated, result.added, result.updated, result.aliases),
      chosen.length > 0 ? tn('importedSites', chosen.length) : '',
      (await granted) ? '' : t('importNoAccess'),
    ];
    return notes.filter(Boolean).join(' ');
  });
  if (imported) cancel();
}
</script>

<template>
  <header class="head">
    <h1>{{ t('navBackup') }}</h1>
  </header>
  <div class="grid">
    <section class="card">
      <h2>{{ t('export') }}</h2>
      <p class="muted">{{ t('exportIntro') }}</p>
      <p>
        <MessageText message="backupApplications" :count="applications" /> ·
        <MessageText message="backupAliases" :count="aliases" /> ·
        <MessageText message="backupSites" :count="Object.keys(portals).length" />
      </p>
      <div>
        <button class="btn primary" type="button" @click="exportFile">{{ t('exportBackup') }}</button>
      </div>
      <p class="meta">{{ t('lastExport', lastExport ? formatDay(lastExport) : t('never')) }}</p>
    </section>

    <section class="card">
      <h2>{{ t('import') }}</h2>
      <template v-if="pending">
        <p>
          <b>{{ pending.fileName }}</b>
          <span v-if="pending.backup.exportedAt" class="muted">
            · {{ t('exportedOn', formatDay(pending.backup.exportedAt)) }}</span
          >
          <br />
          {{ tn('backupContents', pending.backup.applications.length, pending.backup.companyAliases.length) }}
        </p>
        <details v-if="pending.warnings.length" class="warn">
          <summary>{{ tn('backupProblems', pending.warnings.length) }}</summary>
          <ul>
            <li v-for="(warning, i) in pending.warnings" :key="i">{{ warningText(warning) }}</li>
          </ul>
        </details>
        <label class="choice">
          <input v-model="mode" type="radio" value="merge" @change="confirmReplace = false" />
          <span
            ><b>{{ t('merge') }}</b
            ><br /><span class="muted">{{ t('mergeHint') }}</span></span
          >
        </label>
        <label class="choice">
          <input v-model="mode" type="radio" value="replace" />
          <span
            ><b>{{ t('replace') }}</b
            ><br /><span class="muted">{{ t('replaceHint') }}</span></span
          >
        </label>
        <fieldset v-if="pending.sites.length" class="sites">
          <legend>{{ t('importSites') }}</legend>
          <label v-for="site in pending.sites" :key="site.domain">
            <input v-model="selectedSites" type="checkbox" :value="site.domain" />
            {{ site.domain }} <span class="muted">({{ siteLabel(site) }})</span>
          </label>
        </fieldset>
        <div class="actions">
          <button class="btn primary" :class="{ danger: confirmReplace }" type="button" @click="importFile">
            {{ confirmReplace ? t('replaceConfirm') : tn('importApplications', pending.backup.applications.length) }}
          </button>
          <button class="btn" type="button" @click="cancel">{{ t('cancel') }}</button>
        </div>
      </template>
      <template v-else>
        <button
          class="drop"
          :class="{ dragging }"
          type="button"
          @click="fileInput?.click()"
          @dragover.prevent="dragging = true"
          @dragleave="dragging = false"
          @drop.prevent="drop"
        >
          <b>{{ t('dropFile') }}</b>
          <span>{{ t('dropFileHint') }}</span>
        </button>
        <input ref="fileInput" type="file" accept="application/json,.json" hidden @change="pickFile" />
        <p class="meta">{{ t('prototypeBackups') }}</p>
      </template>
    </section>
  </div>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 14px;
  align-items: start;
}

.card {
  display: grid;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

h2 {
  margin: 0;
  font-size: 14px;
}

p {
  margin: 0;
}

.drop {
  display: grid;
  place-items: center;
  gap: 6px;
  padding: 26px;
  border: 2px dashed var(--line);
  border-radius: var(--radius);
  background: none;
  color: var(--muted);
}

.drop:hover,
.drop.dragging {
  border-color: var(--accent);
  color: var(--fg);
}

.choice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.choice:has(input:checked) {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 7%, var(--surface));
}

.choice input {
  margin-top: 3px;
  accent-color: var(--accent);
}

.sites {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 6px 10px 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}

.sites input {
  accent-color: var(--accent);
}

details ul {
  margin: 4px 0;
  padding-left: 18px;
}

.actions {
  display: flex;
  gap: 8px;
}
</style>
