import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { sendToBackground } from '@/platform/messages';
import { watchPendings } from '@/platform/session';
import { removePendingPrompt, renderPendingPrompt } from './render';

export class PendingPrompt {
  constructor(private ctx: ContentScriptContext) {
    ctx.onInvalidated(removePendingPrompt);
    ctx.onInvalidated(watchPendings(() => this.refresh()));
  }

  refresh(): void {
    this.show().catch((error: unknown) => {
      if (!this.ctx.isInvalid) console.warn('[DejaApply]', error);
    });
  }

  private async show(): Promise<void> {
    const pendings = await sendToBackground({ type: 'pendingsForTab' });
    if (this.ctx.isInvalid) return;
    renderPendingPrompt(pendings, async (id, decision) => {
      await sendToBackground({ type: 'decidePending', id, decision });
    });
  }
}
