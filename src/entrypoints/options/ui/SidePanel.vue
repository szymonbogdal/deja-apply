<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import AppIcon from '@/components/AppIcon.vue';
import { t } from '@/platform/i18n';

defineProps<{ label: string; wide?: boolean }>();
const emit = defineEmits<{ close: [] }>();

const onKey = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && !event.defaultPrevented) emit('close');
};
onMounted(() => addEventListener('keydown', onKey));
onUnmounted(() => removeEventListener('keydown', onKey));
</script>

<template>
  <div class="scrim" @click="emit('close')"></div>
  <aside class="panel" :class="{ wide }" role="dialog" :aria-label="label">
    <header>
      <slot name="icon" />
      <div class="heading">
        <h2><slot name="title" /></h2>
        <div v-if="$slots.subtitle" class="muted"><slot name="subtitle" /></div>
      </div>
      <button class="ibtn close" type="button" :aria-label="t('close')" @click="emit('close')">
        <AppIcon name="close" />
      </button>
    </header>
    <div class="body"><slot /></div>
    <footer v-if="$slots.footer">
      <slot name="footer-start" />
      <span class="actions"><slot name="footer" /></span>
    </footer>
  </aside>
</template>

<style scoped>
.scrim {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: color-mix(in srgb, #000000 25%, transparent);
}

.panel {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 41;
  display: flex;
  flex-direction: column;
  width: 440px;
  max-width: 100%;
  border-left: 1px solid var(--line);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.panel.wide {
  width: 760px;
}

header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 16px 12px;
  border-bottom: 1px solid var(--line);
}

.heading {
  min-width: 0;
}

h2 {
  margin: 0;
  font-size: 16px;
}

.close {
  margin-left: auto;
}

.body {
  display: grid;
  flex: 1;
  align-content: start;
  gap: 14px;
  padding: 14px 16px;
  overflow: auto;
}

footer {
  display: flex;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--line);
}

.actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}
</style>
