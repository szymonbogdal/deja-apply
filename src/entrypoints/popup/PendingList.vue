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
  <section v-if="pendings.length" class="pendings">
    <p class="small">
      <span class="count">{{ pendings.length }}</span>
      Did you apply?
    </p>
    <ul>
      <li v-for="pending in pendings" :key="pending.id" class="box">
        <a v-if="pending.offer.url" class="offer" :href="pending.offer.url" target="_blank" rel="noopener noreferrer">
          {{ pending.offer.title }}
        </a>
        <span v-else class="offer">{{ pending.offer.title }}</span>
        <span class="small muted">{{ pending.offer.company }}</span>
        <div class="row">
          <button
            class="save"
            type="button"
            title="Save this offer as applied today"
            :disabled="busy === pending.id"
            @click="decide(pending, 'applied')"
          >
            Applied
          </button>
          <button
            type="button"
            title="Save this offer as not interested, so you can skip it on other job boards too"
            :disabled="busy === pending.id"
            @click="decide(pending, 'not-interested')"
          >
            Not interested
          </button>
          <button
            class="link dismiss"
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
    <p class="small muted">Applied and Not interested save the offer. Dismiss saves nothing.</p>
    <p v-if="error" class="err small">{{ error }}</p>
  </section>
</template>

<style scoped>
.pendings {
  display: grid;
  gap: 6px;
}

.pendings p {
  margin: 0;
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

li {
  display: grid;
  gap: 2px;
}

.offer {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row {
  margin-top: 4px;
  gap: 6px;
}

.save {
  background: var(--ok);
  border-color: var(--ok);
  color: #fff;
  font-weight: 600;
}

.dismiss {
  margin-left: auto;
}
</style>
