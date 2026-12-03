<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import type { Company, CompanyName } from '@/lib/companies/companies';
import { run } from '../toast';
import { joinCompany, leaveCompany } from './company-changes';
import CompanyCombobox from './CompanyCombobox.vue';
import NameChip from './NameChip.vue';
import { t } from '@/platform/i18n';

const props = defineProps<{ company: Company; companies: Company[]; shownAs: string }>();
const emit = defineEmits<{ separated: [] }>();
const adding = defineModel<boolean>('adding', { default: false });

const otherNames = computed(() => props.company.names.filter((n) => n.key !== props.shownAs));

async function join(name: string) {
  if (await run(() => joinCompany(name, props.company))) adding.value = false;
}

async function leave(name: CompanyName) {
  if (await run(() => leaveCompany(name, props.company))) emit('separated');
}
</script>

<template>
  <div class="field">
    <span>{{ t('otherNames') }}</span>
    <div class="names">
      <NameChip v-for="name in otherNames" :key="name.key" :name="name.name" @separate="leave(name)" />
      <button v-if="!adding" class="btn sm" type="button" @click="adding = true">
        <AppIcon name="merge" />{{ t('addName') }}
      </button>
    </div>
    <CompanyCombobox v-if="adding" :company="company" :companies="companies" @merge="join" @cancel="adding = false" />
  </div>
</template>

<style scoped>
.names {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
</style>
