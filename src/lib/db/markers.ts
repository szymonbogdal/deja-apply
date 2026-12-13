import { today, type CalendarDate } from '../dates';
import { isSavedOffer } from '../matching/describe';
import { Matcher } from '../matching/matcher';
import { normalizeCompany, normalizeTitle } from '../matching/normalize';
import type { Application, OfferData } from '../matching/types';
import { buildApplication, mergeUrls } from './applications';
import type { DejaApplyDb } from './schema';

export interface MarkedOffer extends OfferData {
  appliedAt?: CalendarDate;
  approximateDate?: string;
}

export interface MarkerNotes {
  dated: string;
  approximate: (shown: string) => string;
  undated: string;
}

function note(notes: MarkerNotes, { appliedAt, approximateDate }: MarkedOffer): string {
  if (!appliedAt) return notes.undated;
  return approximateDate ? notes.approximate(approximateDate) : notes.dated;
}

function withMarker(
  app: Application,
  offer: MarkedOffer,
  level: 'same-offer' | 'not-interested',
  notes: MarkerNotes,
): Application | null {
  const urls = offer.url ? mergeUrls(app.urls, [offer.url]) : app.urls;
  if (level === 'same-offer') return urls.length === app.urls.length ? null : { ...app, urls };
  return {
    ...app,
    status: 'applied',
    source: 'portal-marker',
    appliedAt: offer.appliedAt ?? today(),
    urls,
    notes: [app.notes, note(notes, offer)].filter(Boolean).join('\n\n'),
  };
}

export async function importPortalMarkers(
  db: DejaApplyDb,
  offers: MarkedOffer[],
  notes: MarkerNotes,
): Promise<{ created: number; updated: number }> {
  const valid = offers.filter((o) => normalizeCompany(o.company) && normalizeTitle(o.title));
  if (valid.length === 0) return { created: 0, updated: 0 };
  const counts = await db.transaction('rw', db.applications, db.companyAliases, async () => {
    const apps = await db.applications.toArray();
    const aliases = await db.companyAliases.toArray();
    let matcher = new Matcher(apps, aliases);
    let created = 0;
    let updated = 0;
    for (const offer of valid) {
      const match = matcher.match(offer);
      if (match && isSavedOffer(match.level)) {
        const i = apps.findIndex((a) => a.id === match.best.id);
        const app = withMarker(apps[i]!, offer, match.level, notes);
        if (!app) continue;
        apps[i] = { ...app, updatedAt: new Date().toISOString() };
        await db.applications.put(apps[i]);
        updated++;
      } else {
        const app = buildApplication({
          company: offer.company,
          title: offer.title,
          urls: offer.url ? [offer.url] : [],
          source: 'portal-marker',
          appliedAt: offer.appliedAt,
          notes: note(notes, offer),
        });
        await db.applications.add(app);
        apps.push(app);
        created++;
      }
      matcher = new Matcher(apps, aliases);
    }
    return { created, updated };
  });
  if (counts.created || counts.updated) await db.changed();
  return counts;
}
