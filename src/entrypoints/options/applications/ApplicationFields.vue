<script lang="ts">
export type ApplicationDraft = Record<'company' | 'title' | 'appliedAt' | 'salary' | 'notes' | 'urls', string>;
</script>

<script setup lang="ts">
const draft = defineModel<ApplicationDraft>({ required: true });
</script>

<template>
  <label class="field"><span>Company</span><input v-model="draft.company" class="input" required /></label>
  <label class="field"><span>Job title</span><input v-model="draft.title" class="input" required /></label>
  <div class="pair">
    <label class="field">
      <span>Applied on</span><input v-model="draft.appliedAt" class="input" type="date" required />
    </label>
    <label class="field">
      <span>Salary</span><input v-model="draft.salary" class="input" placeholder="e.g. 20k PLN B2B" />
    </label>
  </div>
  <label class="field">
    <span>Notes</span>
    <textarea v-model="draft.notes" class="input" rows="3" placeholder="Recruiter, next steps, impressions…" />
  </label>
</template>

<style scoped>
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
</style>
