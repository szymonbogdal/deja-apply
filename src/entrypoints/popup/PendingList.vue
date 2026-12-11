<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { errorText } from '@/components/error-text';
import type { PendingApplication, PendingDecision } from '@/lib/pending/pending';
import { t } from '@/platform/i18n';
import { sendToBackground } from '@/platform/messages';
import { watchPendings } from '@/platform/session';

const pendings = ref<PendingApplication[]>([]);
const busy = ref<string | null>(null);
const error = ref('');

async function load() {
  const all = await sendToBackground({ type: 'listPendings' }).catch(() => []);
  pendings.value = all.sort((a, b) => b.createdAt - a.createdAt);
}

async function decide({ id }: PendingApplication, decision: PendingDecision) {
  busy.value = id;
  error.value = '';
  try {
    await sendToBackground({ type: 'decidePending', id, decision });
  } catch (e) {
    error.value = t('couldNotSaveError', errorText(e));
  } finally {
    busy.value = null;
  }
}

onMounted(load);
onUnmounted(watchPendings(() => void load()));
</script>

<template>
  <section v-if="pendings.length" class="section">
    <h2>
      {{ t('pendingTitle') }} <span class="count">{{ pendings.length }}</span>
    </h2>
    <ul>
      <li v-for="pending in pendings" :key="pending.id" class="pending">
        <a v-if="pending.offer.url" class="title" :href="pending.offer.url" target="_blank" rel="noopener noreferrer">
          {{ pending.offer.title }}
        </a>
        <b v-else class="title">{{ pending.offer.title }}</b>
        <span class="muted">{{ pending.offer.company }}</span>
        <div class="actions">
          <button
            class="btn sm primary"
            type="button"
            :title="t('actionAppliedHint')"
            :disabled="busy === pending.id"
            @click="decide(pending, 'applied')"
          >
            {{ t('actionApplied') }}
          </button>
          <button
            class="btn sm"
            type="button"
            :title="t('actionNotInterestedHint')"
            :disabled="busy === pending.id"
            @click="decide(pending, 'not-interested')"
          >
            {{ t('statusNotInterested') }}
          </button>
          <button
            class="btn sm quiet dismiss"
            type="button"
            :title="t('pendingDismissHint')"
            :disabled="busy === pending.id"
            @click="decide(pending, 'dismiss')"
          >
            {{ t('dismiss') }}
          </button>
        </div>
      </li>
    </ul>
    <p v-if="error" class="err">{{ error }}</p>
  </section>
</template>

<style scoped>
h2 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
}

ul {
  display: grid;
  gap: 6px;
  max-height: 260px;
  margin: 0;
  padding: 0;
  overflow: auto;
  list-style: none;
}

.pending {
  display: grid;
  gap: 2px;
  padding: 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.title {
  overflow: hidden;
  color: var(--fg);
  font-weight: 600;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

a.title:hover {
  text-decoration: underline;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.dismiss {
  margin-left: auto;
}

p {
  margin: 0;
}
</style>
