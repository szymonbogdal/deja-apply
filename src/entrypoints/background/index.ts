import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { errorText } from '@/components/error-text';
import { mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS } from '@/lib/config/portals';
import {
  applyAgain,
  createApplication,
  deleteApplication,
  listApplications,
  restoreApplications,
  setStatus,
} from '@/lib/db/applications';
import { importPortalMarkers, type MarkerNotes } from '@/lib/db/markers';
import { matchOffers } from '@/lib/db/matching';
import { DejaApplyDb } from '@/lib/db/schema';
import { injectContentScript, registerContentScript } from '@/platform/content-scripts';
import { t } from '@/platform/i18n';
import { handleBackgroundRequests, sendToTab, type OfferCommand } from '@/platform/messages';
import { hasAllSitesAccess, hasHostAccess, watchHostAccess } from '@/platform/permissions';
import { shareSessionWithContentScripts } from '@/platform/session';
import { bumpDataVersion, loadLocalPortals, watchStorage } from '@/platform/storage';
import { ActionBadge } from './badge';
import { PendingApplications } from './pendings';

async function activeDomains(): Promise<string[]> {
  const domains = Object.keys(mergePortals(BUILTIN_PORTALS, await loadLocalPortals()));
  const granted = await Promise.all(domains.map(hasHostAccess));
  return domains.filter((_, i) => granted[i]);
}

let registration = Promise.resolve();

function syncContentScript(): void {
  registration = registration
    .then(async () => registerContentScript(await activeDomains()))
    .catch((error: unknown) => console.warn('[DejaApply]', error));
}

const OFFER_COMMANDS: Record<string, OfferCommand> = {
  'next-offer': 'next',
  'previous-offer': 'previous',
  'not-interested-offer': 'not-interested',
};

async function offerShortcuts(): Promise<Record<OfferCommand, string>> {
  const shortcuts = { next: '', previous: '', 'not-interested': '' };
  for (const { name, shortcut } of await browser.commands.getAll()) {
    const command = name && OFFER_COMMANDS[name];
    if (command) shortcuts[command] = shortcut ?? '';
  }
  return shortcuts;
}

const MARKER_NOTES: MarkerNotes = {
  dated: t('markerNote'),
  approximate: (shown) => t('markerNoteApproximate', shown),
  undated: t('markerNoteUndated'),
};

const settingsUrl = (hash: string) => `${browser.runtime.getURL('/options.html')}#${hash}`;

export default defineBackground(() => {
  const db = new DejaApplyDb({ onChange: bumpDataVersion });
  const pendings = new PendingApplications(db, () => void badge.showPendings());
  const badge = new ActionBadge(() => pendings.count());

  async function askInTab(tabId: number): Promise<void> {
    if (!(await hasAllSitesAccess()) || !(await pendings.isLinked(tabId))) return;
    try {
      await sendToTab(tabId, { type: 'ping' });
    } catch {
      await injectContentScript(tabId).catch(() => undefined);
    }
  }

  handleBackgroundRequests(errorText, {
    matchOffers: async ({ offers }) => matchOffers(db, offers),
    importMarkers: async ({ offers }) => {
      const counts = await importPortalMarkers(db, offers, MARKER_NOTES);
      await pendings.forgetSaved();
      return counts;
    },
    saveOffer: async ({ offer, status }) => {
      const app = await createApplication(db, {
        company: offer.company,
        title: offer.title,
        status,
        urls: offer.url ? [offer.url] : [],
      });
      await pendings.forgetSaved();
      return app.id;
    },
    applyAgain: async ({ id, url }) => {
      await applyAgain(db, id, url, (appliedBefore) => t('appliedBeforeNote', appliedBefore));
    },
    setStatus: async ({ id, status }) => setStatus(db, [id], status),
    deleteApplication: async ({ id }) => deleteApplication(db, id),
    restoreApplications: async ({ apps }) => restoreApplications(db, apps),
    openApplication: async ({ id }) => {
      await browser.tabs.create({ url: settingsUrl(`applications/${encodeURIComponent(id)}`) });
    },
    showHints: async ({ hints }, sender) => {
      if (sender.tab?.id !== undefined) await badge.showHints(sender.tab.id, hints);
    },
    listCompanies: async () => [...new Set((await listApplications(db)).map((app) => app.company))],
    // A content script cannot ask for a permission: the Sites tab of the options can, with one click.
    openSiteAccess: async ({ domain }) => {
      if (await hasHostAccess(domain)) return true;
      await browser.tabs.create({ url: settingsUrl('sites') });
      return false;
    },
    trackApply: async ({ offer }, sender) => {
      if (sender.tab?.id !== undefined) await pendings.track(offer, sender.tab.id);
    },
    pendingsForTab: async (_, sender) => (sender.tab?.id === undefined ? [] : pendings.forTab(sender.tab.id)),
    listPendings: async () => pendings.list(),
    decidePending: async ({ id, decision }) => pendings.decide(id, decision),
    offerShortcuts,
  });

  browser.commands.onCommand.addListener((command, tab) => {
    const offerCommand = OFFER_COMMANDS[command];
    if (offerCommand && tab?.id !== undefined)
      void sendToTab(tab.id, { type: 'offerCommand', command: offerCommand }).catch(() => undefined);
  });

  browser.tabs.onCreated.addListener((tab) => {
    if (tab.id !== undefined && tab.openerTabId !== undefined) void pendings.linkOpenedTab(tab.openerTabId, tab.id);
  });
  browser.tabs.onRemoved.addListener((tabId) => {
    void pendings.unlinkTab(tabId);
    void badge.forgetTab(tabId);
  });
  browser.tabs.onUpdated.addListener((tabId, { status }) => {
    // The hints belonged to the page that is leaving; the next one reports its own.
    if (status === 'loading') void badge.showHints(tabId, []);
    if (status === 'complete') {
      void pendings.dropExpired();
      void askInTab(tabId);
    }
  });
  browser.permissions.onAdded.addListener(async () => {
    for (const pending of await pendings.list()) for (const tabId of pending.tabIds) await askInTab(tabId);
  });

  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void browser.tabs.create({ url: settingsUrl('welcome') });
  });

  watchStorage({ onPortalsChange: syncContentScript });
  watchHostAccess(syncContentScript);
  syncContentScript();
  void shareSessionWithContentScripts();
  void badge.init().then(() => badge.showPendings());
});
