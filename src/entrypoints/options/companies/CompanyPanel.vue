<script setup lang="ts">
import { applicationLink } from '@/components/options-links';
import type { Company } from '@/lib/companies/companies';
import { t } from '@/platform/i18n';
import CompanyApplications from '../applications/CompanyApplications.vue';
import SidePanel from '../ui/SidePanel.vue';
import CompanyAvatar from './CompanyAvatar.vue';
import CompanyNames from './CompanyNames.vue';
import { describeCompany } from './describe-company';

defineProps<{ company: Company; companies: Company[] }>();
const emit = defineEmits<{ close: []; separated: [] }>();

const openApplication = (id: string) => (location.hash = applicationLink(id));
</script>

<template>
  <SidePanel :label="t('company')" @close="emit('close')">
    <template #icon><CompanyAvatar :name="company.name" /></template>
    <template #title>{{ company.name }}</template>
    <template #subtitle>{{ describeCompany(company) }}</template>

    <CompanyNames :company="company" :companies="companies" :shown-as="company.key" @separated="emit('separated')" />

    <div class="field">
      <span>{{ t('navApplications') }}</span>

      <CompanyApplications :apps="company.apps" @open="openApplication" />
    </div>
  </SidePanel>
</template>
