<script lang="ts">
export type ApplicationDraft = Record<'company' | 'title' | 'appliedAt' | 'salary' | 'notes' | 'urls', string>;
</script>

<script setup lang="ts">
import { t } from '@/platform/i18n';

const draft = defineModel<ApplicationDraft>({ required: true });
</script>

<template>
  <label class="field"
    ><span>{{ t('wizardCompany') }}</span
    ><input v-model="draft.company" class="input" required
  /></label>
  <label class="field"
    ><span>{{ t('wizardJobTitle') }}</span
    ><input v-model="draft.title" class="input" required
  /></label>
  <div class="pair">
    <label class="field">
      <span>{{ t('fieldAppliedOn') }}</span><input v-model="draft.appliedAt" class="input" type="date" required />
    </label>
    <label class="field">
      <span>{{ t('fieldSalary') }}</span><input
        v-model="draft.salary"
        class="input"
        :placeholder="t('fieldSalaryPlaceholder')"
      />
    </label>
  </div>
  <label class="field">
    <span>{{ t('fieldNotes') }}</span>
    <textarea v-model="draft.notes" class="input" rows="3" :placeholder="t('fieldNotesPlaceholder')" />
  </label>
</template>

<style scoped>
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
</style>
