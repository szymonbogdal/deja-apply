import 'fake-indexeddb/auto';
import { afterEach, beforeEach, vi } from 'vitest';
import { DejaApplyDb } from '@/lib/db/schema';
import { Matcher } from '@/lib/matching/matcher';
import type { OfferData } from '@/lib/matching/types';

/** A fresh database for every test, with a spy on change notifications. */
export function useTestDb() {
  const ctx = { db: undefined as unknown as DejaApplyDb, onChange: vi.fn() };
  beforeEach(() => {
    ctx.onChange = vi.fn();
    ctx.db = new DejaApplyDb({ name: `test-${crypto.randomUUID()}`, onChange: ctx.onChange });
  });
  afterEach(async () => {
    await ctx.db.delete();
  });
  return ctx;
}

/** Match levels of offers against everything stored, `null` for no match. */
export async function matchLevels(db: DejaApplyDb, offers: OfferData[]) {
  const matcher = new Matcher(await db.applications.toArray(), await db.companyAliases.toArray());
  return offers.map((offer) => matcher.match(offer)?.level ?? null);
}
