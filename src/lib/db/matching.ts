import { Matcher } from '../matching/matcher';
import type { MatchResult, OfferData } from '../matching/types';
import type { DejaApplyDb } from './schema';

export async function matchOffers(db: DejaApplyDb, offers: OfferData[]): Promise<(MatchResult | null)[]> {
  if (offers.length === 0) return [];
  const [apps, aliases] = await Promise.all([db.applications.toArray(), db.companyAliases.toArray()]);
  const matcher = new Matcher(apps, aliases);
  return offers.map((offer) => matcher.match(offer));
}
