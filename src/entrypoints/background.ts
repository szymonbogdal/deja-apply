import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { createApplication, deleteApplication } from '@/lib/db/applications';
import { importPortalMarkers } from '@/lib/db/markers';
import { matchOffers } from '@/lib/db/matching';
import { DejaApplyDb } from '@/lib/db/schema';
import { formatAppliedDate, MATCH_LABELS, MATCH_SYMBOLS, STATUS_LABELS } from '@/lib/matching/describe';
import type { MatchLevel, MatchResult, MatchThresholds } from '@/lib/matching/types';
import { handleBackgroundRequests } from '@/platform/messages';
import { bumpDataVersion, loadSettings } from '@/platform/storage';

const BADGE_COLORS: Record<MatchLevel, string> = {
  'same-offer': '#16a34a',
  'likely-same': '#d97706',
  'same-company': '#2563eb',
};

async function thresholds(): Promise<MatchThresholds> {
  const settings = await loadSettings();
  return { high: settings.highThreshold, low: settings.lowThreshold };
}

async function showMatchOnIcon(tabId: number, result: MatchResult | null): Promise<void> {
  const name = browser.runtime.getManifest().name;
  if (!result) {
    await browser.action.setBadgeText({ tabId, text: '' });
    await browser.action.setTitle({ tabId, title: name });
    return;
  }
  const { best } = result;
  await browser.action.setBadgeText({ tabId, text: MATCH_SYMBOLS[result.level] });
  await browser.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLORS[result.level] });
  await browser.action.setBadgeTextColor({ tabId, color: '#ffffff' });
  await browser.action.setTitle({
    tabId,
    title: [
      `${name}: ${MATCH_LABELS[result.level]}`,
      `${best.company} · ${best.title}`,
      `${formatAppliedDate(best.appliedAt)} · ${STATUS_LABELS[best.status]}`,
    ].join('\n'),
  });
}

export default defineBackground(() => {
  const db = new DejaApplyDb({ onChange: bumpDataVersion });

  handleBackgroundRequests({
    matchOffers: async ({ offers }) => matchOffers(db, offers, await thresholds()),
    importMarkers: async ({ offers }) => importPortalMarkers(db, offers, await thresholds()),
    saveOffer: async ({ offer }) => {
      const app = await createApplication(db, {
        company: offer.company,
        title: offer.title,
        urls: offer.url ? [offer.url] : [],
      });
      return app.id;
    },
    deleteApplication: ({ id }) => deleteApplication(db, id),
    checkPage: async ({ offer }, sender) => {
      const [result = null] = await matchOffers(db, [offer], await thresholds());
      if (sender.tab?.id !== undefined) await showMatchOnIcon(sender.tab.id, result);
      return result;
    },
  });
});
