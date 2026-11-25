import { defineBackground } from 'wxt/utils/define-background';
import { createApplication } from '@/lib/db/applications';
import { importPortalMarkers } from '@/lib/db/markers';
import { matchOffers } from '@/lib/db/matching';
import { DejaApplyDb } from '@/lib/db/schema';
import type { MatchThresholds } from '@/lib/matching/types';
import { handleBackgroundRequests } from '@/platform/messages';
import { bumpDataVersion, loadSettings } from '@/platform/storage';

async function thresholds(): Promise<MatchThresholds> {
  const settings = await loadSettings();
  return { high: settings.highThreshold, low: settings.lowThreshold };
}

export default defineBackground(() => {
  const db = new DejaApplyDb({ onChange: bumpDataVersion });

  handleBackgroundRequests({
    matchOffers: async ({ offers }) => matchOffers(db, offers, await thresholds()),
    importMarkers: async ({ offers }) => importPortalMarkers(db, offers, await thresholds()),
    saveOffer: async ({ offer }) => {
      await createApplication(db, { company: offer.company, title: offer.title, urls: offer.url ? [offer.url] : [] });
    },
  });
});
