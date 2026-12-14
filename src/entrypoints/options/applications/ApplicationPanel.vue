<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { companyLink } from '@/components/options-links';
import type { Company } from '@/lib/companies/companies';
import { parseCalendarDate } from '@/lib/dates';
import { restoreApplications, updateApplication, type ApplicationInput } from '@/lib/db/applications';
import type { Application, Status } from '@/lib/matching/types';
import { formatDate, t } from '@/platform/i18n';
import CompanyAvatar from '../companies/CompanyAvatar.vue';
import CompanyNames from '../companies/CompanyNames.vue';
import { db } from '../data';
import { run } from '../toast';
import SidePanel from '../ui/SidePanel.vue';
import { changeStatus, removeApplication } from './application-changes';
import ApplicationFields, { type ApplicationDraft } from './ApplicationFields.vue';
import CompanyApplications from './CompanyApplications.vue';
import { offerLinks, parseLinks, siteOf } from './offer-links';
import StatusMenu from './StatusMenu.vue';

const props = defineProps<{ app: Application; company?: Company; companies: Company[]; addingName: boolean }>();
const emit = defineEmits<{ close: []; open: [id: string] }>();

const toDraft = (app: Application): ApplicationDraft => ({
  company: app.company,
  title: app.title,
  appliedAt: app.appliedAt,
  salary: app.salary ?? '',
  notes: app.notes ?? '',
  urls: app.urls.join('\n'),
});

const draft = ref<ApplicationDraft>(toDraft(props.app));
const editingLinks = ref(false);
const combo = ref(props.addingName);

watch(
  () => props.app.id,
  () => {
    draft.value = toDraft(props.app);
    editingLinks.value = false;
    combo.value = false;
  },
);
watch(
  () => props.addingName,
  (adding) => adding && (combo.value = true),
);

const otherApps = computed(() => props.company?.apps.filter((a) => a.id !== props.app.id) ?? []);
const links = computed(() => offerLinks(props.app));
const site = computed(() => siteOf(props.app));

function patch(): Partial<ApplicationInput> {
  const before = toDraft(props.app);
  const edited = draft.value;
  const changes: Partial<ApplicationInput> = {};
  if (edited.company !== before.company) changes.company = edited.company;
  if (edited.title !== before.title) changes.title = edited.title;
  if (edited.appliedAt !== before.appliedAt) {
    const appliedAt = parseCalendarDate(edited.appliedAt);
    if (!appliedAt) throw new Error(t('invalidDate'));
    changes.appliedAt = appliedAt;
  }
  if (edited.salary !== before.salary) changes.salary = edited.salary;
  if (edited.notes !== before.notes) changes.notes = edited.notes;
  if (edited.urls !== before.urls) changes.urls = parseLinks(edited.urls);
  return changes;
}

async function save() {
  const before = props.app;
  const saved = await run(async () => {
    const changes = patch();
    if (Object.keys(changes).length === 0) return;
    await updateApplication(db, before.id, changes);
    return { text: t('savedCompany', draft.value.company), undo: () => restoreApplications(db, [before]) };
  });
  if (saved) emit('close');
}

const setStatus = (status: Status) => run(() => changeStatus([props.app], status));

async function remove() {
  if (await run(() => removeApplication(props.app))) emit('close');
}
</script>

<template>
  <SidePanel :label="t('application')" @close="emit('close')">
    <template #icon><CompanyAvatar :name="company?.name ?? app.company" /></template>
    <template #title>
      <a v-if="company" class="company" :href="companyLink(company.key)" :title="t('showCompany')">{{ app.company }}</a>
      <template v-else>{{ app.company }}</template>
    </template>
    <template #subtitle>{{ app.title }}</template>

    <div class="status">
      <StatusMenu :status="app.status" @change="setStatus" />
      <span class="meta">{{
        site ? t('appliedOnSite', formatDate(app.appliedAt), site) : t('appliedDate', formatDate(app.appliedAt))
      }}</span>
    </div>
    <p v-if="app.source === 'portal-marker'" class="note">
      {{ t('fromJobBoardNote') }}
    </p>

    <form id="application-form" class="form" @submit.prevent="save">
      <ApplicationFields v-model="draft" />
      <div class="field">
        <span>
          {{ t('offerLinks') }}
          <button v-if="!editingLinks" class="btn sm quiet" type="button" @click="editingLinks = true">
            {{ t('edit') }}
          </button>
        </span>
        <textarea
          v-if="editingLinks"
          v-model="draft.urls"
          class="input"
          rows="2"
          :placeholder="t('offerLinksPlaceholder')"
        />
        <div v-else class="links">
          <a v-for="url in links" :key="url" :href="url" target="_blank" rel="noopener">{{
            url.replace(/^https?:\/\//, '')
          }}</a>
          <span v-if="links.length === 0" class="muted">{{ t('none') }}</span>
        </div>
      </div>
    </form>

    <CompanyNames
      v-if="company"
      v-model:adding="combo"
      :company="company"
      :companies="companies"
      :shown-as="app.companyKey"
    />

    <div v-if="otherApps.length" class="field">
      <span>
        {{ t('otherApplications', company?.name ?? '') }}
        <a v-if="company" :href="companyLink(company.key)" class="btn sm quiet">{{ t('showCompany') }}</a>
      </span>
      <CompanyApplications :apps="otherApps" @open="emit('open', $event)" />
    </div>

    <template #footer-start>
      <button class="btn danger" type="button" @click="remove">{{ t('delete') }}</button>
    </template>
    <template #footer>
      <button class="btn" type="button" @click="emit('close')">{{ t('cancel') }}</button>
      <button class="btn primary" type="submit" form="application-form">{{ t('save') }}</button>
    </template>
  </SidePanel>
</template>

<style scoped>
.status {
  display: flex;
  align-items: center;
  gap: 8px;
}

.note {
  margin: 0;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--m-likely) 10%, var(--surface));
  font-size: 12px;
}

.form {
  display: grid;
  gap: 12px;
}

.field > span {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.links {
  display: grid;
  gap: 4px;
}

.links a {
  overflow: hidden;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.links a:hover {
  text-decoration: underline;
}

.company {
  color: inherit;
  text-decoration: none;
}

.company:hover {
  text-decoration: underline;
}
</style>
