<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import type { Company } from '@/lib/companies/companies';
import CompanyApplications from '../applications/CompanyApplications.vue';
import { applicationLink } from '../links';
import SidePanel from '../ui/SidePanel.vue';
import CompanyAvatar from './CompanyAvatar.vue';
import { describeCompany } from './describe-company';
import { t } from '@/platform/i18n';

defineProps<{ pair: [Company, Company] }>();
const emit = defineEmits<{ close: []; same: []; different: [] }>();

const openApplication = (id: string) => (location.hash = applicationLink(id));
</script>

<template>
  <SidePanel :label="t('compareCompanies')" wide @close="emit('close')">
    <template #header>
      <div class="heading">
        <h2>{{ t('compareTitle') }}</h2>
        <div class="muted">{{ t('compareIntro') }}</div>
      </div>
    </template>

    <div class="columns">
      <section v-for="company in pair" :key="company.key">
        <div class="who">
          <CompanyAvatar :name="company.name" />
          <div class="heading">
            <b>{{ company.name }}</b>
            <div class="meta">{{ describeCompany(company) }}</div>
          </div>
        </div>
        <p v-if="company.names.length > 1" class="meta">
          {{
            t(
              'alsoNamedList',
              company.names
                .slice(1)
                .map((n) => n.name)
                .join(', '),
            )
          }}
        </p>
        <CompanyApplications :apps="company.apps" @open="openApplication" />
      </section>
    </div>

    <template #footer>
      <button class="btn quiet" type="button" @click="emit('different')">{{ t('compareDifferent') }}</button>
      <span class="push">
        <button class="btn" type="button" @click="emit('close')">{{ t('cancel') }}</button>
        <button class="btn primary" type="button" @click="emit('same')">
          <AppIcon name="merge" />{{ t('sameCompany') }}
        </button>
      </span>
    </template>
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

.columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 16px;
}

section {
  display: grid;
  align-content: start;
  gap: 8px;
  min-width: 0;
}

.who {
  display: flex;
  align-items: center;
  gap: 10px;
}

p {
  margin: 0;
}

.push {
  display: flex;
  gap: 8px;
  margin-left: auto;
}
</style>
