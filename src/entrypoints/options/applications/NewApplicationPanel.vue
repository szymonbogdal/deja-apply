<script setup lang="ts">
import { computed, ref } from 'vue';
import { parseCalendarDate, today } from '@/lib/dates';
import { createApplication, deleteApplication } from '@/lib/db/applications';
import { MATCH_LABELS, MATCH_SYMBOLS, summarizeMatch } from '@/lib/matching/describe';
import { Matcher } from '@/lib/matching/matcher';
import type { Application, CompanyAlias, Status } from '@/lib/matching/types';
import { db } from '../data';
import { run } from '../toast';
import SidePanel from '../ui/SidePanel.vue';
import ApplicationFields, { type ApplicationDraft } from './ApplicationFields.vue';
import StatusMenu from './StatusMenu.vue';

const props = defineProps<{ applications: Application[]; aliases: CompanyAlias[] }>();
const emit = defineEmits<{ close: []; open: [id: string] }>();

const draft = ref<ApplicationDraft>({ company: '', title: '', appliedAt: today(), salary: '', notes: '', urls: '' });
const status = ref<Status>('applied');

const urls = computed(() => draft.value.urls.split(/\s+/).filter(Boolean));
const matcher = computed(() => new Matcher(props.applications, props.aliases));
const match = computed(() => {
  const { company, title } = draft.value;
  if (!company.trim() || !title.trim()) return null;
  return matcher.value.match({ company, title, url: urls.value[0] });
});
const summary = computed(() => match.value && summarizeMatch(match.value));

async function save() {
  const saved = await run(async () => {
    const appliedAt = parseCalendarDate(draft.value.appliedAt);
    if (!appliedAt) throw new Error('Enter a valid application date.');
    const { company, title, salary, notes } = draft.value;
    const app = await createApplication(db, {
      company,
      title,
      status: status.value,
      appliedAt,
      urls: urls.value,
      salary,
      notes,
    });
    return { text: `Added: ${app.company}, ${app.title}`, undo: () => deleteApplication(db, app.id) };
  });
  if (saved) emit('close');
}
</script>

<template>
  <SidePanel label="New application" @close="emit('close')">
    <template #header>
      <div>
        <h2>New application</h2>
        <div class="muted">For applications sent by email, through a recruiter or on a site DejaApply cannot read.</div>
      </div>
    </template>

    <div class="status">
      <span class="meta">Status</span>
      <StatusMenu :status="status" @change="status = $event" />
    </div>

    <form id="new-application-form" class="form" @submit.prevent="save">
      <ApplicationFields v-model="draft" />
      <label class="field">
        <span>Offer links</span>
        <textarea v-model="draft.urls" class="input" rows="2" placeholder="One address per line" />
      </label>
    </form>

    <div v-if="match && summary" class="match" :class="`m-${match.level}`">
      <p>
        <b>{{ MATCH_SYMBOLS[match.level] }} {{ MATCH_LABELS[match.level] }}</b>
        <span>{{ [summary.main, summary.sub].filter(Boolean).join(' · ') }}</span>
      </p>
      <button class="btn sm" type="button" @click="emit('open', match.best.id)">Open it</button>
    </div>

    <template #footer>
      <span class="push">
        <button class="btn" type="button" @click="emit('close')">Cancel</button>
        <button class="btn primary" type="submit" form="new-application-form">Add</button>
      </span>
    </template>
  </SidePanel>
</template>

<style scoped>
h2 {
  margin: 0;
  font-size: 16px;
}

.status {
  display: flex;
  align-items: center;
  gap: 8px;
}

.form {
  display: grid;
  gap: 12px;
}

.match {
  --level: var(--m-company);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--level) 10%, var(--surface));
  font-size: 12.5px;
}

.match p {
  display: grid;
  flex: 1;
  gap: 2px;
  margin: 0;
}

.match b {
  color: var(--level);
}

.m-same-offer {
  --level: var(--m-same);
}

.m-likely-same {
  --level: var(--m-likely);
}

.m-not-interested {
  --level: var(--m-ni);
}

.push {
  display: flex;
  gap: 8px;
  margin-left: auto;
}
</style>
