<script setup lang="ts">
import { computed, ref } from 'vue';
import { configErrorText, errorText } from '@/components/error-text';
import { siteDomain, type PortalEntry } from '@/lib/config/portals';
import { isPortalDomain, validatePortalEntry } from '@/lib/config/validate';
import { t } from '@/platform/i18n';
import { MessageText } from '../ui/message-text';

const props = defineProps<{ domain?: string; entry?: PortalEntry; taken: string[] }>();
const emit = defineEmits<{ save: [domain: string, entry: PortalEntry]; cancel: [] }>();

const TEMPLATE = { card: '', title: '', company: '' };

const domainText = ref('');
const json = ref(JSON.stringify(props.entry ?? TEMPLATE, null, 2));

function toDomain(text: string): string {
  const value = text.trim();
  try {
    return siteDomain({}, value.includes('://') ? new URL(value).hostname : value);
  } catch {
    return value;
  }
}

const domain = computed(() => props.domain ?? toDomain(domainText.value));

const domainError = computed(() => {
  if (props.domain) return null;
  if (!domain.value) return t('domainMissing');
  if (!isPortalDomain(domain.value)) return t('domainInvalid');
  if (props.taken.includes(domain.value)) return t('domainTaken');
  return null;
});

const parsed = computed<{ entry: PortalEntry | null; errors: string[] }>(() => {
  let raw: unknown;
  try {
    raw = JSON.parse(json.value);
  } catch (error) {
    return { entry: null, errors: [t('invalidJson', errorText(error))] };
  }
  const errors = validatePortalEntry(raw);
  return { entry: errors.length > 0 ? null : (raw as PortalEntry), errors: errors.map(configErrorText) };
});

function save() {
  if (!domainError.value && parsed.value.entry) emit('save', domain.value, parsed.value.entry);
}
</script>

<template>
  <form id="portal-form" class="editor" @submit.prevent="save">
    <label v-if="!props.domain" class="field">
      <span>{{ t('domainLabel') }}</span>
      <input v-model="domainText" class="input" type="text" placeholder="nofluffjobs.com" required />
    </label>
    <p v-if="!props.domain && domainText && domainError" class="err">{{ domainError }}</p>
    <label class="field">
      <span>{{ t('selectorsJson') }}</span>
      <textarea v-model="json" class="input code" rows="14" spellcheck="false" />
    </label>
    <ul v-if="parsed.errors.length" class="err">
      <li v-for="error in parsed.errors" :key="error">{{ error }}</li>
    </ul>
    <details class="meta">
      <summary>{{ t('fields') }}</summary>
      <ul>
        <li><MessageText message="fieldCard" /></li>
        <li><MessageText message="fieldTitleCompany" /></li>
        <li><MessageText message="fieldLink" /></li>
        <li><MessageText message="fieldApplied" /></li>
        <li><MessageText message="fieldOffer" /></li>
      </ul>
      <MessageText message="fieldsOfferOnly" />
      <br />
      <MessageText message="fieldsGeneratedClasses" />
    </details>
  </form>
  <div class="actions">
    <button class="btn" type="button" @click="emit('cancel')">{{ t('cancel') }}</button>
    <button class="btn primary" type="submit" form="portal-form" :disabled="!!domainError || !parsed.entry">
      {{ t('save') }}
    </button>
  </div>
</template>

<style scoped>
.editor {
  display: grid;
  gap: 12px;
}

.code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}

ul {
  margin: 4px 0 8px;
  padding-left: 18px;
}

p {
  margin: 0;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
