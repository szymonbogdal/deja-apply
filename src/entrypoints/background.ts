import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { mergePortals } from '@/lib/config/layers';
import { BUILTIN_PORTALS, coveredByBuiltIn } from '@/lib/config/portals';
import { createApplication, deleteApplication, listApplications } from '@/lib/db/applications';
import { importPortalMarkers } from '@/lib/db/markers';
import { matchOffers } from '@/lib/db/matching';
import { DejaApplyDb } from '@/lib/db/schema';
import { formatAppliedDate, MATCH_LABELS, MATCH_SYMBOLS, STATUS_LABELS } from '@/lib/matching/describe';
import type { MatchLevel, MatchResult, MatchThresholds } from '@/lib/matching/types';
import { registerContentScript } from '@/platform/content-scripts';
import { handleBackgroundRequests } from '@/platform/messages';
import { hasHostAccess, watchHostAccess } from '@/platform/permissions';
import { bumpDataVersion, loadLocalPortals, loadSettings, watchStorage } from '@/platform/storage';

const BADGE_COLORS: Record<MatchLevel, string> = {
  'same-offer': '#16a34a',
  'not-interested': '#4b5563',
  'likely-same': '#d97706',
  'same-company': '#2563eb',
};

const HINT_COLOR = '#ea580c';

async function thresholds(): Promise<MatchThresholds> {
  const settings = await loadSettings();
  return { high: settings.highThreshold, low: settings.lowThreshold };
}

function iconState(result: MatchResult | null, hints: number): { text: string; color?: string; title: string[] } {
  if (result) {
    const { best } = result;
    return {
      text: MATCH_SYMBOLS[result.level],
      color: BADGE_COLORS[result.level],
      title: [
        MATCH_LABELS[result.level],
        `${best.company} · ${best.title}`,
        `${formatAppliedDate(best.appliedAt)} · ${STATUS_LABELS[best.status]}`,
      ],
    };
  }

  if (hints > 0) return { text: String(hints), color: HINT_COLOR, title: ['finish setting up this site'] };
  return { text: '', title: [] };
}

async function showOnIcon(tabId: number, result: MatchResult | null, hints: number): Promise<void> {
  const { text, color, title } = iconState(result, hints);
  const name = browser.runtime.getManifest().name;
  await browser.action.setBadgeText({ tabId, text });
  if (color) {
    await browser.action.setBadgeBackgroundColor({ tabId, color });
    await browser.action.setBadgeTextColor({ tabId, color: '#ffffff' });
  }
  await browser.action.setTitle({ tabId, title: title.length ? `${name}: ${title.join('\n')}` : name });
}

async function grantedCustomDomains(): Promise<string[]> {
  const domains = Object.keys(mergePortals(BUILTIN_PORTALS, await loadLocalPortals())).filter(
    (domain) => !coveredByBuiltIn(domain),
  );
  const granted = await Promise.all(domains.map(hasHostAccess));
  return domains.filter((_, i) => granted[i]);
}

let registration = Promise.resolve();

function syncContentScript(): void {
  registration = registration
    .then(async () => registerContentScript(await grantedCustomDomains()))
    .catch((error: unknown) => console.warn('[DejaApply]', error));
}

export default defineBackground(() => {
  const db = new DejaApplyDb({ onChange: bumpDataVersion });

  handleBackgroundRequests({
    matchOffers: async ({ offers }) => matchOffers(db, offers, await thresholds()),
    importMarkers: async ({ offers }) => importPortalMarkers(db, offers, await thresholds()),
    saveOffer: async ({ offer, status }) => {
      const app = await createApplication(db, {
        company: offer.company,
        title: offer.title,
        status,
        urls: offer.url ? [offer.url] : [],
      });
      return app.id;
    },
    deleteApplication: ({ id }) => deleteApplication(db, id),
    showOnIcon: async ({ result, hints }, sender) => {
      if (sender.tab?.id !== undefined) await showOnIcon(sender.tab.id, result, hints);
    },
    listCompanies: async () => [...new Set((await listApplications(db)).map((app) => app.company))],
    // A content script cannot ask for a permission: the Sites tab of the options can, with one click.
    openSiteAccess: async ({ domain }) => {
      if (coveredByBuiltIn(domain) || (await hasHostAccess(domain))) return true;
      await browser.tabs.create({ url: `${browser.runtime.getURL('/options.html')}#sites` });
      return false;
    },
  });

  watchStorage({ onPortalsChange: syncContentScript });
  watchHostAccess(syncContentScript);
  syncContentScript();
});
