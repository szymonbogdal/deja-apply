<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { areSimilar, type Company } from '@/lib/companies/companies';
import { fold, normalizeCompany } from '@/lib/matching/normalize';
import { t, tn } from '@/platform/i18n';
import { MessageText } from '../ui/message-text';
import { otherNames } from './describe-company';

const props = defineProps<{ company: Company; companies: Company[] }>();
const emit = defineEmits<{ merge: [name: string]; cancel: [] }>();

interface Option {
  id: string;
  group: string;
  name: string;
  parts: [string, string, string];
  meta: string;
  fresh?: boolean;
}

const query = ref('');
const active = ref(0);
const picked = ref<string | null>(null);
const root = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const listId = `combo-${Math.random().toString(36).slice(2)}`;

function highlight(name: string, q: string): [string, string, string] {
  const chars = [...name];
  let folded = '';
  const charAt: number[] = [];
  chars.forEach((char, i) => {
    const part = fold(char);
    folded += part;
    charAt.push(...Array<number>(part.length).fill(i));
  });
  const at = q ? folded.indexOf(q) : -1;
  if (at < 0) return [name, '', ''];
  const start = charAt[at]!;
  const end = charAt[at + q.length - 1]! + 1;
  return [chars.slice(0, start).join(''), chars.slice(start, end).join(''), chars.slice(end).join('')];
}

function option(company: Company, group: string, q = ''): Option {
  const meta = [
    tn('applicationCount', company.apps.length),
    company.names.length > 1 ? t('alsoNamed', otherNames(company)) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return { id: company.key, group, name: company.name, parts: highlight(company.name, q), meta };
}

const options = computed<Option[]>(() => {
  const others = props.companies.filter((c) => c.key !== props.company.key);
  const text = query.value.trim();
  const q = fold(text);
  if (!q) {
    const similar = others.filter((c) => areSimilar(c, props.company));
    return [
      ...similar.map((c) => option(c, t('comboSimilar'))),
      ...others.filter((c) => !similar.includes(c)).map((c) => option(c, t('comboAll'))),
    ];
  }
  const matches = others.filter((c) => c.names.some((n) => fold(n.name).includes(q)));
  const list = matches.map((c) => option(c, t('comboMatches'), q));
  const key = normalizeCompany(text);
  const known = props.companies.some((c) => c.names.some((n) => n.key === key));
  if (key && !known)
    list.push({
      id: `new:${key}`,
      group: t('comboNewName'),
      name: text,
      parts: [text, '', ''],
      meta: t('comboNoApplications'),
      fresh: true,
    });
  return list;
});

watch(query, () => (active.value = 0));

async function move(step: number) {
  const count = options.value.length;
  if (!count) return;
  active.value = (active.value + step + count) % count;
  await nextTick();
  document.getElementById(`${listId}-${active.value}`)?.scrollIntoView({ block: 'nearest' });
}

function pick(index = active.value) {
  const chosen = options.value[index];
  if (chosen) picked.value = chosen.name;
}

async function back() {
  picked.value = null;
  await nextTick();
  input.value?.focus();
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') void move(1);
  else if (event.key === 'ArrowUp') void move(-1);
  else if (event.key === 'Enter') pick();
  else if (event.key === 'Escape') emit('cancel');
  else return;
  event.preventDefault();
}

onMounted(() => {
  root.value?.scrollIntoView({ block: 'nearest' });
  input.value?.focus({ preventScroll: true });
});
</script>

<template>
  <div ref="root" class="combo">
    <div v-if="picked" class="confirm">
      <p><MessageText message="comboConfirm" :values="[picked, company.name]" /></p>
      <button class="btn sm primary" type="button" @click="emit('merge', picked)">
        <AppIcon name="merge" />{{ t('sameCompany') }}
      </button>
      <button class="btn sm" type="button" @click="back">{{ t('back') }}</button>
    </div>
    <template v-else>
      <label class="muted" :for="`${listId}-input`">
        <MessageText message="comboLabel" :values="[company.name]" />
      </label>
      <label class="search">
        <AppIcon name="search" />
        <input
          :id="`${listId}-input`"
          ref="input"
          v-model="query"
          class="input"
          :placeholder="tn('comboPlaceholder', companies.length - 1)"
          autocomplete="off"
          role="combobox"
          aria-expanded="true"
          :aria-controls="listId"
          :aria-activedescendant="options.length ? `${listId}-${active}` : undefined"
          @keydown="onKey"
        />
      </label>
      <div :id="listId" class="list" role="listbox">
        <template v-for="(item, i) in options" :key="item.id">
          <div v-if="i === 0 || options[i - 1]!.group !== item.group" class="group">{{ item.group }}</div>
          <div
            :id="`${listId}-${i}`"
            class="option"
            :class="{ active: i === active }"
            role="option"
            :aria-selected="i === active"
            @mousemove="active = i"
            @click="pick(i)"
          >
            <span v-if="item.fresh">{{ t('comboAdd', item.name) }}</span>
            <span v-else>
              {{ item.parts[0] }}<mark>{{ item.parts[1] }}</mark
              >{{ item.parts[2] }}
            </span>
            <span class="meta">{{ item.meta }}</span>
          </div>
        </template>
        <p v-if="options.length === 0" class="muted empty">{{ t('comboEmpty') }}</p>
      </div>
      <div class="foot">
        <span class="meta">{{ t('comboKeys') }}</span>
        <button class="btn sm" type="button" @click="emit('cancel')">{{ t('cancel') }}</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.combo {
  display: grid;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.combo > label.muted {
  font-size: 12px;
}

.list {
  max-height: 220px;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
}

.group {
  padding: 6px 10px 2px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.option {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  padding: 6px 10px;
  cursor: pointer;
}

.option.active {
  background: color-mix(in srgb, var(--accent) 12%, var(--surface));
}

.option > span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.option .meta {
  white-space: nowrap;
}

mark {
  border-radius: 2px;
  background: color-mix(in srgb, var(--accent) 25%, transparent);
  color: inherit;
}

.empty {
  margin: 0;
  padding: 8px 10px;
}

.foot,
.confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.foot .meta {
  flex: 1;
}

.confirm p {
  flex: 1 1 220px;
  margin: 0;
}
</style>
