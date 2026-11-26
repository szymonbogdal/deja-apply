import { browser } from 'wxt/browser';
import { matchPatterns } from '@/lib/config/portals';

const SCRIPT_ID = 'custom-portals';
const SCRIPT_FILE = 'content-scripts/content.js';

export async function registerContentScript(domains: string[]): Promise<void> {
  const [current] = await browser.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (domains.length === 0) {
    if (current) await browser.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
    return;
  }
  const script = {
    id: SCRIPT_ID,
    js: [SCRIPT_FILE],
    matches: matchPatterns(domains),
    runAt: 'document_idle' as const,
    persistAcrossSessions: true,
  };
  if (current) await browser.scripting.updateContentScripts([script]);
  else await browser.scripting.registerContentScripts([script]);
}

export async function injectContentScript(tabId: number): Promise<void> {
  await browser.scripting.executeScript({ target: { tabId }, files: [`/${SCRIPT_FILE}` as const] });
}
