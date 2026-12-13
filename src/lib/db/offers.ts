import { Matcher } from '../matching/matcher';
import type { Application, MatchResult, OfferData, Status } from '../matching/types';
import { createApplication } from './applications';
import type { DejaApplyDb } from './schema';

export async function matchOffers(db: DejaApplyDb, offers: OfferData[]): Promise<(MatchResult | null)[]> {
  if (offers.length === 0) return [];
  const [apps, aliases] = await Promise.all([db.applications.toArray(), db.companyAliases.toArray()]);
  const matcher = new Matcher(apps, aliases);
  return offers.map((offer) => matcher.match(offer));
}

export function saveOffer(db: DejaApplyDb, { company, title, url }: OfferData, status: Status): Promise<Application> {
  return createApplication(db, { company, title, status, urls: url ? [url] : [] });
}
