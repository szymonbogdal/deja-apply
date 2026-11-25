<script setup lang="ts">
import { ref } from 'vue';
import { parseCalendarDate } from '@/lib/dates';
import { addAlias } from '@/lib/db/aliases';
import { deleteApplication, updateApplication, type ApplicationInput } from '@/lib/db/applications';
import { formatAppliedDate, STATUS_LABELS } from '@/lib/matching/describe';
import { STATUSES, type Application, type Status } from '@/lib/matching/types';
import { db } from './data';
import { useFlash } from './flash';

const props = defineProps<{ app: Application; companiesList: string }>();

type Panel = 'edit' | 'alias' | 'delete' | null;
type Draft = Record<'company' | 'title' | 'appliedAt' | 'salary' | 'notes' | 'urls', string>;

const panel = ref<Panel>(null);
const draft = ref<Draft | null>(null);
const otherCompany = ref('');
const { flash, run } = useFlash();

function toDraft(app: Application): Draft {
  return {
    company: app.company,
    title: app.title,
    appliedAt: app.appliedAt,
    salary: app.salary ?? '',
    notes: app.notes ?? '',
    urls: app.urls.join('\n'),
  };
}

let opened: Draft | null = null;

function toggle(next: Exclude<Panel, null>) {
  panel.value = panel.value === next ? null : next;
  if (panel.value === 'edit') {
    opened = toDraft(props.app);
    draft.value = { ...opened };
  }
  otherCompany.value = '';
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

const setStatus = (status: Status) =>
  run(async () => {
    await updateApplication(db, props.app.id, { status });
    return `Status changed to “${STATUS_LABELS[status]}”.`;
  });

async function saveEdit() {
  const edited = draft.value;
  if (!edited || !opened) return;
  const before = opened;
  const saved = await run(async () => {
    const patch: Partial<ApplicationInput> = {};
    if (edited.company !== before.company) patch.company = edited.company;
    if (edited.title !== before.title) patch.title = edited.title;
    if (edited.appliedAt !== before.appliedAt) {
      const appliedAt = parseCalendarDate(edited.appliedAt);
      if (!appliedAt) throw new Error('Enter a valid application date.');
      patch.appliedAt = appliedAt;
    }
    if (edited.salary !== before.salary) patch.salary = edited.salary;
    if (edited.notes !== before.notes) patch.notes = edited.notes;
    if (edited.urls !== before.urls) patch.urls = edited.urls.split(/\s+/).filter(Boolean);
    if (Object.keys(patch).length === 0) return;
    await updateApplication(db, props.app.id, patch);
    return 'Saved.';
  });
  if (saved) panel.value = null;
}

async function linkCompany() {
  const other = otherCompany.value.trim();
  const linked = await run(async () => {
    const alias = await addAlias(db, other, props.app.company);
    return alias
      ? `“${other}” is now the same company as “${props.app.company}”.`
      : 'These names already mean the same company.';
  });
  if (linked) panel.value = null;
}

const remove = () => run(() => deleteApplication(db, props.app.id));
</script>

<template>
  <li>
    <div class="head">
      <div class="who">
        <strong>{{ app.company }}</strong>
        <span v-if="app.source === 'portal-marker'" class="tag" title="Saved from the job board's “applied” marker">
          from job board
        </span>
      </div>
      <select
        :value="app.status"
        class="status"
        aria-label="Status"
        @change="setStatus(($event.target as HTMLSelectElement).value as Status)"
      >
        <option v-for="status in STATUSES" :key="status" :value="status">{{ STATUS_LABELS[status] }}</option>
      </select>
    </div>
    <div>{{ app.title }}</div>
    <div class="small muted">
      <span>{{ formatAppliedDate(app.appliedAt) }}</span>
      <template v-for="url in app.urls" :key="url">
        · <a :href="url" target="_blank" rel="noopener" :title="url">{{ host(url) }}</a>
      </template>
      <template v-if="app.salary"> · {{ app.salary }}</template>
    </div>
    <div v-if="app.notes" class="notes small">{{ app.notes }}</div>

    <div class="actions small">
      <button class="link" type="button" @click="toggle('edit')">Edit</button>
      <button class="link" type="button" @click="toggle('alias')">Same company as…</button>
      <button class="link danger" type="button" @click="toggle('delete')">Delete</button>
      <span v-if="flash" :class="flash.error ? 'err' : 'ok'">{{ flash.text }}</span>
    </div>

    <form v-if="panel === 'edit' && draft" class="box panel" @submit.prevent="saveEdit">
      <label class="field"><span>Company</span><input v-model="draft.company" type="text" required /></label>
      <label class="field"><span>Job title</span><input v-model="draft.title" type="text" required /></label>
      <div class="row">
        <label class="field grow">
          <span>Application date</span><input v-model="draft.appliedAt" type="date" required />
        </label>
        <label class="field grow"><span>Salary</span><input v-model="draft.salary" type="text" /></label>
      </div>
      <label class="field"><span>Notes</span><textarea v-model="draft.notes" rows="2" /></label>
      <label class="field"> <span>Offer addresses, one per line</span><textarea v-model="draft.urls" rows="2" /></label>
      <div class="row">
        <button class="primary" type="submit">Save</button>
        <button type="button" @click="panel = null">Cancel</button>
      </div>
    </form>

    <form v-else-if="panel === 'alias'" class="box panel" @submit.prevent="linkCompany">
      <label class="field">
        <span>Another name of the same company, e.g. a recruitment agency or the name used on another job board</span>
        <input v-model="otherCompany" type="text" :list="companiesList" required />
      </label>
      <div class="row">
        <button class="primary" type="submit">Link with “{{ app.company }}”</button>
        <button type="button" @click="panel = null">Cancel</button>
      </div>
    </form>

    <div v-else-if="panel === 'delete'" class="box panel">
      <p v-if="app.source === 'portal-marker'" class="warn">
        This application was saved from the job board's “applied” marker. It will come back the next time a list with
        that marker is opened, unless automatic import is turned off in Settings.
      </p>
      <p>Delete the application to {{ app.company }}: {{ app.title }}?</p>
      <div class="row">
        <button class="primary danger" type="button" @click="remove">Delete</button>
        <button type="button" @click="panel = null">Cancel</button>
      </div>
    </div>
  </li>
</template>

<style scoped>
li {
  padding: 10px 0;
  border-top: 1px solid var(--border);
}

.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.who {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.status {
  width: auto;
  padding: 2px 4px;
}

.notes {
  margin-top: 2px;
  white-space: pre-wrap;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 4px;
}

.panel {
  margin-top: 8px;
}

.panel p {
  margin: 0 0 8px;
}
</style>
