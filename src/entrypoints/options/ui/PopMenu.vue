<script setup lang="ts">
import { nextTick, onUnmounted, ref } from 'vue';

const MARGIN = 8;

const open = ref(false);
const anchor = ref<HTMLElement | null>(null);
const menu = ref<HTMLElement | null>(null);
const position = ref({ top: 0, left: 0 });

const items = () => [...(menu.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];

async function show() {
  open.value = true;
  await nextTick();
  const rect = anchor.value!.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = menu.value!;
  const below = rect.bottom + 4 + height <= innerHeight - MARGIN;
  position.value = {
    top: below ? rect.bottom + 4 : Math.max(MARGIN, rect.top - 4 - height),
    left: Math.max(MARGIN, Math.min(rect.left, innerWidth - width - MARGIN)),
  };
  items()[0]?.focus();
  addEventListener('mousedown', onOutside, true);
  addEventListener('scroll', close, true);
  addEventListener('resize', close);
}

function close() {
  if (!open.value) return;
  open.value = false;
  removeEventListener('mousedown', onOutside, true);
  removeEventListener('scroll', close, true);
  removeEventListener('resize', close);
}

function onOutside(event: MouseEvent) {
  const target = event.target as Node;
  if (!menu.value?.contains(target) && !anchor.value?.contains(target)) close();
}

const toggle = () => (open.value ? close() : void show());

function onKey(event: KeyboardEvent) {
  const list = items();
  const at = list.indexOf(document.activeElement as HTMLButtonElement);
  if (event.key === 'Escape') {
    close();
    anchor.value?.querySelector<HTMLElement>('button')?.focus();
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    list[(at + step + list.length) % list.length]?.focus();
  } else return;
  event.stopPropagation();
}

onUnmounted(close);
</script>

<template>
  <span ref="anchor" class="anchor"><slot name="trigger" :toggle="toggle" :open="open" /></span>
  <Teleport to="body">
    <div
      v-if="open"
      ref="menu"
      class="pop"
      role="menu"
      :style="{ top: `${position.top}px`, left: `${position.left}px` }"
      @click="close"
      @keydown="onKey"
    >
      <slot />
    </div>
  </Teleport>
</template>

<style scoped>
.anchor {
  display: inline-flex;
}

.pop {
  position: fixed;
  z-index: 60;
  display: grid;
  min-width: 190px;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.pop :slotted(button) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 6px;
  background: none;
  text-align: left;
}

.pop :slotted(button:hover),
.pop :slotted(button:focus-visible) {
  background: var(--surface-2);
  outline: none;
}

.pop :slotted(button.current)::after {
  content: '✓';
  color: var(--muted);
}

.pop :slotted(button.danger) {
  color: var(--danger);
}

.pop :slotted(hr) {
  width: 100%;
  margin: 4px 0;
  border: 0;
  border-top: 1px solid var(--line);
}
</style>
