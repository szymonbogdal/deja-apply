<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import type { PendingApplication, PendingDecision } from '@/lib/pending/pending';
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
    error.value = `Could not save: ${e instanceof Error ? e.message : String(e)}`;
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
      Did you apply? <span class="count">{{ pendings.length }}</span>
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
            title="Save this offer as applied today"
            :disabled="busy === pending.id"
            @click="decide(pending, 'applied')"
          >
            ✓ Applied
          </button>
          <button
            class="btn sm"
            type="button"
            title="Save this offer as not interested, so you can skip it on other job boards too"
            :disabled="busy === pending.id"
            @click="decide(pending, 'not-interested')"
          >
            Not interested
          </button>
          <button
            class="btn sm quiet dismiss"
            type="button"
            title="Save nothing and leave the offer unmarked"
            :disabled="busy === pending.id"
            @click="decide(pending, 'dismiss')"
          >
            Dismiss
          </button>
        </div>
      </li>
    </ul>
    <p v-if="error" class="err">{{ error }}</p>
  </section>
</template>

<style scoped>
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
