<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import type { Company, CompanyName } from '@/lib/companies/companies';
import { parseCalendarDate } from '@/lib/dates';
import { restoreApplications, updateApplication, type ApplicationInput } from '@/lib/db/applications';
import { formatAppliedDate, STATUS_LABELS } from '@/lib/matching/describe';
import type { Application, Status } from '@/lib/matching/types';
import { changeStatus, removeApplication, siteOf } from './application-changes';
import { joinCompany, leaveCompany } from './company-changes';
import CompanyAvatar from './CompanyAvatar.vue';
import CompanyCombobox from './CompanyCombobox.vue';
import { db } from './data';
import NameChip from './NameChip.vue';
import SidePanel from './SidePanel.vue';
import StatusMenu from './StatusMenu.vue';
import { run } from './toast';

const props = defineProps<{ app: Application; company?: Company; companies: Company[]; addingName: boolean }>();
const emit = defineEmits<{ close: []; open: [id: string] }>();

type Draft = Record<'company' | 'title' | 'appliedAt' | 'salary' | 'notes' | 'urls', string>;

const toDraft = (app: Application): Draft => ({
  company: app.company,
  title: app.title,
  appliedAt: app.appliedAt,
  salary: app.salary ?? '',
  notes: app.notes ?? '',
  urls: app.urls.join('\n'),
});

const draft = ref<Draft>(toDraft(props.app));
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

const otherNames = computed(() => props.company?.names.filter((n) => n.key !== props.app.companyKey) ?? []);
const otherApps = computed(() => props.company?.apps.filter((a) => a.id !== props.app.id) ?? []);
const links = computed(() => props.app.urls.filter((url) => /^https?:/.test(url)));
const site = computed(() => siteOf(props.app));

function patch(): Partial<ApplicationInput> {
  const before = toDraft(props.app);
  const edited = draft.value;
  const changes: Partial<ApplicationInput> = {};
  if (edited.company !== before.company) changes.company = edited.company;
  if (edited.title !== before.title) changes.title = edited.title;
  if (edited.appliedAt !== before.appliedAt) {
    const appliedAt = parseCalendarDate(edited.appliedAt);
    if (!appliedAt) throw new Error('Enter a valid application date.');
    changes.appliedAt = appliedAt;
  }
  if (edited.salary !== before.salary) changes.salary = edited.salary;
  if (edited.notes !== before.notes) changes.notes = edited.notes;
  if (edited.urls !== before.urls) changes.urls = edited.urls.split(/\s+/).filter(Boolean);
  return changes;
}

async function save() {
  const before = props.app;
  const saved = await run(async () => {
    const changes = patch();
    if (Object.keys(changes).length === 0) return;
    await updateApplication(db, before.id, changes);
    return { text: `Saved: ${draft.value.company}`, undo: () => restoreApplications(db, [before]) };
  });
  if (saved) emit('close');
}

const setStatus = (status: Status) => run(() => changeStatus([props.app], status));

async function remove() {
  if (await run(() => removeApplication(props.app))) emit('close');
}

async function join(name: string) {
  const company = props.company;
  if (company && (await run(() => joinCompany(name, company)))) combo.value = false;
}

function leave(name: CompanyName) {
  const company = props.company;
  if (company) void run(() => leaveCompany(name, company));
}
</script>

<template>
  <SidePanel label="Application" @close="emit('close')">
    <template #header>
      <CompanyAvatar :name="company?.name ?? app.company" />
      <div class="heading">
        <h2>{{ app.company }}</h2>
        <div class="muted">{{ app.title }}</div>
      </div>
    </template>

    <div class="status">
      <StatusMenu :status="app.status" @change="setStatus" />
      <span class="meta"
        >applied {{ formatAppliedDate(app.appliedAt) }}<template v-if="site"> on {{ site }}</template></span
      >
    </div>
    <p v-if="app.source === 'portal-marker'" class="note">
      Saved from the job board’s “Applied” marker. If you delete it, it comes back the next time a list with that marker
      is opened.
    </p>

    <form id="application-form" class="form" @submit.prevent="save">
      <label class="field"><span>Company</span><input v-model="draft.company" class="input" required /></label>
      <label class="field"><span>Job title</span><input v-model="draft.title" class="input" required /></label>
      <div class="pair">
        <label class="field">
          <span>Applied on</span><input v-model="draft.appliedAt" class="input" type="date" required />
        </label>
        <label class="field">
          <span>Salary</span><input v-model="draft.salary" class="input" placeholder="e.g. 20k PLN B2B" />
        </label>
      </div>
      <label class="field">
        <span>Notes</span>
        <textarea v-model="draft.notes" class="input" rows="3" placeholder="Recruiter, next steps, impressions…" />
      </label>
      <div class="field">
        <span>
          Offer links
          <button v-if="!editingLinks" class="btn sm quiet" type="button" @click="editingLinks = true">Edit</button>
        </span>
        <textarea v-if="editingLinks" v-model="draft.urls" class="input" rows="2" placeholder="One address per line" />
        <div v-else class="links">
          <a v-for="url in links" :key="url" :href="url" target="_blank" rel="noopener">{{
            url.replace(/^https?:\/\//, '')
          }}</a>
          <span v-if="links.length === 0" class="muted">None</span>
        </div>
      </div>
    </form>

    <div class="field">
      <span>Same company, other names</span>
      <div class="names">
        <NameChip v-for="name in otherNames" :key="name.key" :name="name.name" @separate="leave(name)" />
        <button v-if="!combo" class="btn sm" type="button" @click="combo = true">
          <AppIcon name="merge" />Add a name
        </button>
      </div>
      <CompanyCombobox
        v-if="combo && company"
        :company="company"
        :companies="companies"
        @merge="join"
        @cancel="combo = false"
      />
    </div>

    <div v-if="otherApps.length" class="field">
      <span>Other applications to {{ company?.name }}</span>
      <div class="others">
        <button v-for="other in otherApps" :key="other.id" type="button" @click="emit('open', other.id)">
          <span class="title">{{ other.title }}</span>
          <span class="meta">{{ formatAppliedDate(other.appliedAt) }}</span>
          <span class="st" :class="`st-${other.status}`">{{ STATUS_LABELS[other.status] }}</span>
        </button>
      </div>
    </div>

    <template #footer>
      <button class="btn danger" type="button" @click="remove">Delete</button>
      <span class="push">
        <button class="btn" type="button" @click="emit('close')">Cancel</button>
        <button class="btn primary" type="submit" form="application-form">Save</button>
      </span>
    </template>
  </SidePanel>
</template>

<style scoped>
.heading {
  min-width: 0;
}

h2 {
  margin: 0;
  font-size: 16px;
}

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

.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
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

.names {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.others {
  display: grid;
  gap: 2px;
  padding: 6px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.others button {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 8px;
  align-items: center;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: none;
  text-align: left;
}

.others button:hover {
  background: var(--surface);
}

.others .title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.push {
  display: flex;
  gap: 8px;
  margin-left: auto;
}
</style>
