<script setup lang="ts">
import type { Company } from '@/lib/companies/companies';
import CompanyApplications from '../applications/CompanyApplications.vue';
import { applicationLink } from '../links';
import SidePanel from '../ui/SidePanel.vue';
import CompanyAvatar from './CompanyAvatar.vue';
import CompanyNames from './CompanyNames.vue';
import { describeCompany } from './describe-company';
import { t } from '@/platform/i18n';

defineProps<{ company: Company; companies: Company[] }>();
const emit = defineEmits<{ close: []; separated: [] }>();

const openApplication = (id: string) => (location.hash = applicationLink(id));
</script>

<template>
  <SidePanel :label="t('wizardCompany')" @close="emit('close')">
    <template #header>
      <CompanyAvatar :name="company.name" />
      <div class="heading">
        <h2>{{ company.name }}</h2>
        <div class="muted">{{ describeCompany(company) }}</div>
      </div>
    </template>

    <CompanyNames :company="company" :companies="companies" :shown-as="company.key" @separated="emit('separated')" />

    <div class="field">
      <span>{{ t('navApplications') }}</span>

      <CompanyApplications :apps="company.apps" @open="openApplication" />
    </div>
  </SidePanel>
</template>

<style scoped>
.heading {
  min-width: 0;
}

h2 {
  margin: 0;
  font-size: 16px;
}
</style>
