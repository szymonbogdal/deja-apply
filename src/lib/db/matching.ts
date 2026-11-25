import { Matcher } from '../matching/matcher';
import type { MatchResult, MatchThresholds, OfferData } from '../matching/types';
import type { DejaApplyDb } from './schema';

export async function matchOffers(
  db: DejaApplyDb,
  offers: OfferData[],
  thresholds: MatchThresholds,
): Promise<(MatchResult | null)[]> {
  if (offers.length === 0) return [];
  const [apps, aliases] = await Promise.all([db.applications.toArray(), db.companyAliases.toArray()]);
  const matcher = new Matcher(apps, aliases, thresholds);
  return offers.map((offer) => matcher.match(offer));
}
