import 'fake-indexeddb/auto';
import { afterEach, beforeEach, vi } from 'vitest';
import { matchOffers } from '@/lib/db/matching';
import { DejaApplyDb } from '@/lib/db/schema';
import type { OfferData } from '@/lib/matching/types';

/** A fresh database for every test, with a spy on change notifications. */
export function useTestDb() {
  const ctx = { db: undefined as unknown as DejaApplyDb, onChange: vi.fn() };
  beforeEach(() => {
    ctx.onChange = vi.fn();
    ctx.db = new DejaApplyDb(ctx.onChange);
  });
  afterEach(async () => {
    await ctx.db.delete();
  });
  return ctx;
}

/** Match levels of offers against everything stored, `null` for no match. */
export async function matchLevels(db: DejaApplyDb, offers: OfferData[]) {
  return (await matchOffers(db, offers)).map((result) => result?.level ?? null);
}
