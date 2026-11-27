import type { MatchResult } from '@/lib/matching/types';
import { sendToBackground } from '@/platform/messages';

export class ActionIcon {
  private result: MatchResult | null = null;
  private hints = 0;

  async showMatch(result: MatchResult | null): Promise<void> {
    this.result = result;
    await this.send();
  }

  async showHints(hints: number): Promise<void> {
    if (hints === this.hints) return;
    this.hints = hints;
    await this.send();
  }

  private async send(): Promise<void> {
    await sendToBackground({ type: 'showOnIcon', result: this.result, hints: this.hints });
  }
}
