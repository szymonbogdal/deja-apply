<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue';
import { t } from '@/platform/i18n';
import { closeToast, toast, undoToast } from '../toast';
</script>

<template>
  <div v-if="toast" :key="toast.id" class="toast" :class="{ error: toast.error }" role="status">
    <span>{{ toast.text }}</span>
    <button v-if="toast.undo" class="btn sm" type="button" @click="undoToast">{{ t('undo') }}</button>
    <button class="ibtn" type="button" :aria-label="t('close')" @click="closeToast"><AppIcon name="close" /></button>
  </div>
</template>

<style scoped>
.toast {
  position: fixed;
  bottom: 18px;
  left: 50%;
  z-index: 70;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: calc(100% - 32px);
  padding: 8px 8px 8px 14px;
  border-radius: var(--radius);
  background: var(--fg);
  color: var(--surface);
  box-shadow: var(--shadow);
  transform: translateX(-50%);
}

.toast.error {
  background: var(--danger);
  color: #ffffff;
}

.toast .btn {
  border-color: color-mix(in srgb, currentColor 35%, transparent);
  background: transparent;
  color: inherit;
}

.toast .ibtn {
  color: inherit;
}

.toast .ibtn:hover {
  background: color-mix(in srgb, currentColor 15%, transparent);
  color: inherit;
}
</style>
