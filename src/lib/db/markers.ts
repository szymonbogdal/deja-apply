import { today, type CalendarDate } from '../dates';
import { Matcher } from '../matching/matcher';
import { normalizeCompany, normalizeTitle } from '../matching/normalize';
import type { MatchThresholds, OfferData } from '../matching/types';
import { buildApplication, mergeUrls } from './applications';
import type { DejaApplyDb } from './schema';

export interface MarkedOffer extends OfferData {
  appliedAt?: CalendarDate;
  approximateDate?: string;
}

const NOTE_DATED = 'Saved automatically from the portal\'s "applied" marker.';
const NOTE_UNDATED = `${NOTE_DATED} The portal did not show the application date; this is the day it was detected.`;

function note({ appliedAt, approximateDate }: MarkedOffer): string {
  if (!appliedAt) return NOTE_UNDATED;
  if (approximateDate) return `${NOTE_DATED} The portal showed "${approximateDate}", so the date is approximate.`;
  return NOTE_DATED;
}

/** Runs on every scan of a list, so an offer already saved may at most gain its URL, never a duplicate. */
export async function importPortalMarkers(
  db: DejaApplyDb,
  offers: MarkedOffer[],
  thresholds: MatchThresholds,
): Promise<{ created: number; updated: number }> {
  const valid = offers.filter((o) => normalizeCompany(o.company) && normalizeTitle(o.title));
  if (valid.length === 0) return { created: 0, updated: 0 };
  const counts = await db.transaction('rw', db.applications, db.companyAliases, async () => {
    const apps = await db.applications.toArray();
    const aliases = await db.companyAliases.toArray();
    let matcher = new Matcher(apps, aliases, thresholds);
    let created = 0;
    let updated = 0;
    for (const offer of valid) {
      const match = matcher.match(offer);
      if (match?.level === 'same-offer') {
        const app = apps.find((a) => a.id === match.best.id);
        if (!app || !offer.url) continue;
        const urls = mergeUrls(app.urls, [offer.url]);
        if (urls.length === app.urls.length) continue;
        Object.assign(app, { urls, updatedAt: new Date().toISOString() });
        await db.applications.put(app);
        updated++;
        continue;
      }
      // The portal knows better: the user applied after all, so the record becomes the application.
      if (match?.level === 'not-interested') {
        const app = apps.find((a) => a.id === match.best.id);
        if (!app) continue;
        Object.assign(app, {
          status: 'applied',
          source: 'portal-marker',
          appliedAt: offer.appliedAt ?? today(),
          urls: offer.url ? mergeUrls(app.urls, [offer.url]) : app.urls,
          notes: [app.notes, note(offer)].filter(Boolean).join('\n\n'),
          updatedAt: new Date().toISOString(),
        });
        await db.applications.put(app);
        matcher = new Matcher(apps, aliases, thresholds);
        updated++;
        continue;
      }
      const app = buildApplication({
        company: offer.company,
        title: offer.title,
        urls: offer.url ? [offer.url] : [],
        source: 'portal-marker',
        appliedAt: offer.appliedAt,
        notes: note(offer),
      });
      await db.applications.add(app);
      apps.push(app);
      matcher = new Matcher(apps, aliases, thresholds);
      created++;
    }
    return { created, updated };
  });
  if (counts.created || counts.updated) await db.changed();
  return counts;
}
