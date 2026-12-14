<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { companyLink } from '@/components/options-links';
import type { Company } from '@/lib/companies/companies';
import { noReplyDays } from '@/lib/matching/describe';
import type { Application, Status } from '@/lib/matching/types';
import { formatDate, t } from '@/platform/i18n';
import CompanyAvatar from '../companies/CompanyAvatar.vue';
import { run } from '../toast';
import PopMenu from '../ui/PopMenu.vue';
import { changeStatus, removeApplication } from './application-changes';
import { offerLinks, siteOf } from './offer-links';
import StatusMenu from './StatusMenu.vue';

const props = defineProps<{ app: Application; company?: Company; selected: boolean }>();
const emit = defineEmits<{ open: []; sameCompany: [] }>();

const mainName = computed(() => props.company?.name ?? props.app.company);
const noReply = computed(() => noReplyDays(props.app));
const offerUrl = computed(() => offerLinks(props.app)[0]);

const setStatus = (status: Status) => run(() => changeStatus([props.app], status));
const remove = () => run(() => removeApplication(props.app));
const openOffer = () => offerUrl.value && window.open(offerUrl.value, '_blank', 'noopener');
</script>

<template>
  <div
    class="row"
    :class="{ selected }"
    role="button"
    tabindex="0"
    @click="emit('open')"
    @keydown.enter.self="emit('open')"
  >
    <CompanyAvatar :name="mainName" />
    <div class="text">
      <div class="who">
        <b>{{ app.company }}</b>
        <a
          v-if="company && mainName !== app.company"
          class="aka"
          :href="companyLink(company.key)"
          :title="t('showCompany')"
          @click.stop
          >{{ t('asCompany', mainName) }}</a
        >
        <span v-if="app.source === 'portal-marker'" class="tag" :title="t('fromJobBoardHint')">
          {{ t('fromJobBoard') }}
        </span>
      </div>
      <div class="muted title">{{ app.title }}</div>
    </div>
    <StatusMenu :status="app.status" @change="setStatus" />
    <div class="date meta">
      {{ formatDate(app.appliedAt) }}<br />
      <span v-if="noReply !== null" class="warn">{{ t('noReplyDays', noReply) }}</span>
      <span v-else>{{ siteOf(app) }}</span>
    </div>
    <PopMenu>
      <template #trigger="{ toggle }">
        <button class="ibtn" type="button" :aria-label="t('moreActions')" @click.stop="toggle">
          <AppIcon name="more" />
        </button>
      </template>
      <button type="button" role="menuitem" @click="emit('open')">{{ t('edit') }}</button>
      <button type="button" role="menuitem" @click="emit('sameCompany')">{{ t('sameCompanyAs') }}</button>
      <button type="button" role="menuitem" :disabled="!offerUrl" @click="openOffer">{{ t('openOffer') }}</button>
      <hr />
      <button class="danger" type="button" role="menuitem" @click="remove">{{ t('delete') }}</button>
    </PopMenu>
  </div>
</template>

<style scoped>
.row {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr) auto 110px 26px;
  gap: 12px;
  align-items: center;
  padding: 10px 12px;
  border-top: 1px solid var(--line);
  cursor: pointer;
}

.row:first-child {
  border-top: 0;
}

.row:hover {
  background: var(--surface-2);
}

.row.selected {
  background: color-mix(in srgb, var(--accent) 8%, var(--surface));
}

.text,
.who,
.title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.who {
  display: flex;
  align-items: center;
  gap: 6px;
}

.aka {
  color: var(--muted);
  font-size: 12px;
  text-decoration: none;
}

.aka:hover {
  color: var(--fg);
  text-decoration: underline;
}

.date {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
