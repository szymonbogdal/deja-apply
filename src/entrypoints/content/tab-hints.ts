import { sendToBackground, type PageHint } from '@/platform/messages';

export class TabHints {
  private shown: string | null = null;

  async show(hints: PageHint[]): Promise<void> {
    const key = hints.join();
    if (key === this.shown) return;
    this.shown = key;
    await sendToBackground({ type: 'showHints', hints });
  }
}
