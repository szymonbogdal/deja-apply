import { ref } from 'vue';

export interface Flash {
  text: string;
  error: boolean;
}

export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function useFlash(timeoutMs = 3000) {
  const flash = ref<Flash | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const show = (text: string, error = false) => {
    clearTimeout(timer);
    flash.value = { text, error };
    if (!error) timer = setTimeout(() => (flash.value = null), timeoutMs);
  };

  async function run(action: () => Promise<string | void>): Promise<boolean> {
    try {
      const text = await action();
      if (text) show(text);
      else flash.value = null;
      return true;
    } catch (error) {
      show(errorText(error), true);
      return false;
    }
  }

  return { flash, show, run };
}
