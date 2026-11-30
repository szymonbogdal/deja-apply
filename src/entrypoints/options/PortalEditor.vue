<script setup lang="ts">
import { computed, ref } from 'vue';
import type { PortalEntry } from '@/lib/config/portals';
import { isPortalDomain, validatePortalEntry } from '@/lib/config/validate';

const props = defineProps<{ domain?: string; entry?: PortalEntry; taken: string[] }>();
const emit = defineEmits<{ save: [domain: string, entry: PortalEntry]; cancel: [] }>();

const TEMPLATE = { card: '', title: '', company: '' };

const domainText = ref('');
const json = ref(JSON.stringify(props.entry ?? TEMPLATE, null, 2));

function toDomain(text: string): string {
  const value = text.trim().toLowerCase();
  if (!value.includes('://')) return value;
  try {
    return new URL(value).hostname.replace(/^www\./, '');
  } catch {
    return value;
  }
}

const domain = computed(() => props.domain ?? toDomain(domainText.value));

const domainError = computed(() => {
  if (props.domain) return null;
  if (!domain.value) return 'Enter the domain of the site.';
  if (!isPortalDomain(domain.value)) return 'Enter a bare domain, e.g. nofluffjobs.com.';
  if (props.taken.includes(domain.value)) return 'This site is already on the list: edit it there.';
  return null;
});

const parsed = computed<{ entry: PortalEntry | null; errors: string[] }>(() => {
  let raw: unknown;
  try {
    raw = JSON.parse(json.value);
  } catch (error) {
    return { entry: null, errors: [`Invalid JSON: ${error instanceof Error ? error.message : String(error)}`] };
  }
  const errors = validatePortalEntry(raw);
  return { entry: errors.length > 0 ? null : (raw as PortalEntry), errors };
});

function save() {
  if (!domainError.value && parsed.value.entry) emit('save', domain.value, parsed.value.entry);
}
</script>

<template>
  <form class="box editor" @submit.prevent="save">
    <label v-if="!props.domain" class="field">
      <span>Domain (the site and its subdomains), or a link to its list of offers</span>
      <input v-model="domainText" type="text" placeholder="nofluffjobs.com" required />
    </label>
    <p v-if="!props.domain && domainText && domainError" class="err small">{{ domainError }}</p>
    <label class="field">
      <span>Selectors (JSON)</span>
      <textarea v-model="json" rows="10" spellcheck="false" />
    </label>
    <ul v-if="parsed.errors.length" class="err small">
      <li v-for="error in parsed.errors" :key="error">{{ error }}</li>
    </ul>
    <details class="small muted">
      <summary>Fields</summary>
      <ul>
        <li>
          <code>card</code>: one offer on the list; <code>closest:&lt;link selector&gt;</code> takes the largest element
          around each offer link that holds no other offer
        </li>
        <li><code>title</code>, <code>company</code>: inside the card</li>
        <li><code>link</code> (optional): the link to the offer, inside the card</li>
        <li><code>applied</code> (optional): the job board's own “applied” marker, inside the card</li>
        <li>
          <code>offer</code> (optional): <code>{ "title": …, "company": …, "apply": … }</code> on the page of a single
          offer; <code>apply</code> is its “Apply” button, so DejaApply can ask whether you applied. Without the title
          and the company, the offer is read from the data the page gives to search engines.
        </li>
      </ul>
      Leave out <code>card</code>, <code>title</code> and <code>company</code> for a site where offers only open, such
      as <code>{}</code>: its offer pages are then read from the data they give to search engines.
      <br />
      Avoid generated class names such as <code>css-1abc</code> or <code>sc-…</code>: they change with every release of
      the site.
    </details>
    <div class="row">
      <button class="primary" type="submit" :disabled="!!domainError || !parsed.entry">Save</button>
      <button type="button" @click="emit('cancel')">Cancel</button>
    </div>
  </form>
</template>

<style scoped>
.editor {
  margin-top: 8px;
}

textarea {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}

ul {
  margin: 4px 0 8px;
  padding-left: 18px;
}

details {
  margin-bottom: 8px;
}
</style>
