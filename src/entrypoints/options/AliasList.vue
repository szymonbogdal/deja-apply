<script setup lang="ts">
import { computed } from 'vue';
import { removeAlias } from '@/lib/db/aliases';
import type { CompanyAlias } from '@/lib/matching/types';
import { db } from './data';
import { useFlash } from './flash';

const props = defineProps<{ aliases: CompanyAlias[] }>();

const aliasName = (a: CompanyAlias) => a.aliasName ?? a.aliasKey;
const canonicalName = (a: CompanyAlias) => a.canonicalName ?? a.canonicalKey;

const sorted = computed(() =>
  [...props.aliases].sort(
    (a, b) => canonicalName(a).localeCompare(canonicalName(b)) || aliasName(a).localeCompare(aliasName(b)),
  ),
);

const { flash, run } = useFlash();

const remove = (alias: CompanyAlias) =>
  run(async () => {
    await removeAlias(db, alias.aliasKey);
    return `“${aliasName(alias)}” and “${canonicalName(alias)}” are separate companies again.`;
  });
</script>

<template>
  <section>
    <p class="muted small">
      Names linked here count as one company, e.g. a recruitment agency and its client, or a company listed under
      different names on different job boards. Link them with “Same company as…” on the Applications tab.
    </p>
    <p v-if="flash" :class="['small', flash.error ? 'err' : 'ok']">{{ flash.text }}</p>
    <p v-if="aliases.length === 0" class="muted">No company aliases.</p>
    <table v-else>
      <tbody>
        <tr v-for="alias in sorted" :key="alias.aliasKey">
          <td>{{ aliasName(alias) }}</td>
          <td class="muted">=</td>
          <td>{{ canonicalName(alias) }}</td>
          <td><button class="link danger" type="button" @click="remove(alias)">Unlink</button></td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
table {
  border-collapse: collapse;
}

td {
  padding: 4px 12px 4px 0;
  border-top: 1px solid var(--border);
}
</style>
