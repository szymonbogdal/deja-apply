import { shallowRef } from 'vue';
import { t } from '@/platform/i18n';

interface Toast {
  id: number;
  text: string;
  error: boolean;
  undo?: () => Promise<unknown>;
}

export interface Change {
  text: string;
  undo?: () => Promise<unknown>;
}

const SHOWN_MS = 6000;

export const toast = shallowRef<Toast | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
let lastId = 0;

export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function showToast(text: string, { error = false, undo }: { error?: boolean; undo?: Toast['undo'] } = {}): void {
  clearTimeout(timer);
  toast.value = { id: ++lastId, text, error, undo };
  if (!error) timer = setTimeout(closeToast, SHOWN_MS);
}

export function closeToast(): void {
  clearTimeout(timer);
  toast.value = null;
}

export async function run(action: () => Promise<Change | string | void>): Promise<boolean> {
  try {
    const result = await action();
    if (typeof result === 'string') showToast(result);
    else if (result) showToast(result.text, { undo: result.undo });
    return true;
  } catch (error) {
    showToast(errorText(error), { error: true });
    return false;
  }
}

export async function undoToast(): Promise<void> {
  const undo = toast.value?.undo;
  if (!undo) return;
  closeToast();
  await run(async () => {
    await undo();
    return t('undone');
  });
}
