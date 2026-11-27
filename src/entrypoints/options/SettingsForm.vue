<script setup lang="ts">
import { ref, watch } from 'vue';
import type { Settings } from '@/lib/settings/settings';
import { saveSettings } from '@/platform/storage';
import { useFlash } from './flash';

const props = defineProps<{ settings: Settings }>();

type Draft = Omit<Settings, 'highThreshold' | 'lowThreshold'> & { highPercent: number; lowPercent: number };

const toDraft = ({ highThreshold, lowThreshold, ...flags }: Settings): Draft => ({
  ...flags,
  highPercent: Math.round(highThreshold * 100),
  lowPercent: Math.round(lowThreshold * 100),
});

const draft = ref<Draft>(toDraft(props.settings));
watch(
  () => props.settings,
  (settings) => (draft.value = toDraft(settings)),
);
const { flash, run } = useFlash();

const save = () =>
  run(async () => {
    const { highPercent, lowPercent, ...flags } = draft.value;
    const percents = [highPercent, lowPercent];
    if (percents.some((p) => typeof p !== 'number' || !(p >= 0 && p <= 100))) {
      throw new Error('Thresholds must be between 0 and 100%.');
    }
    if (lowPercent > highPercent) throw new Error('The “possibly the same” threshold cannot be above the other one.');
    await saveSettings({ ...flags, highThreshold: highPercent / 100, lowThreshold: lowPercent / 100 });
    return 'Saved. Open job board tabs update their marks on their own.';
  });
</script>

<template>
  <form @submit.prevent="save">
    <section>
      <h2>Matching</h2>
      <p class="muted small">
        An offer matches an application only when the company is the same (aliases included). Job titles are then
        compared word by word after normalization; the similarity is shown in each mark's tooltip, which helps to set
        the thresholds.
      </p>
      <div class="row thresholds">
        <label class="field grow">
          <span>“Already applied to this offer” from (%)</span>
          <input v-model.number="draft.highPercent" type="number" min="0" max="100" step="5" required />
        </label>
        <label class="field grow">
          <span>“Possibly the same offer” from (%)</span>
          <input v-model.number="draft.lowPercent" type="number" min="0" max="100" step="5" required />
        </label>
      </div>
    </section>

    <section>
      <h2>Job boards</h2>
      <label class="check">
        <input v-model="draft.autoImportPortalMarker" type="checkbox" />
        Save offers the job board marks as “applied” automatically
      </label>
      <label class="check">
        <input v-model="draft.dimApplied" type="checkbox" />
        Grey out offers you have already applied to or are not interested in
      </label>
      <label class="check">
        <input v-model="draft.showSaveButton" type="checkbox" />
        Show “+ Save” buttons on offer lists
      </label>
      <label class="check">
        <input v-model="draft.showNotInterestedButton" type="checkbox" />
        Show “Not interested” buttons on offer lists
      </label>
    </section>

    <div class="row">
      <button class="primary" type="submit">Save settings</button>
      <span v-if="flash" :class="['small', flash.error ? 'err' : 'ok']">{{ flash.text }}</span>
    </div>
  </form>
</template>

<style scoped>
section {
  margin-bottom: 20px;
}

.thresholds {
  max-width: 560px;
  align-items: flex-end;
}
</style>
