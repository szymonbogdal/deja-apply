import { CompanyResolver } from '../matching/aliases';
import { normalizeCompany } from '../matching/normalize';
import type { CompanyAlias } from '../matching/types';
import type { DejaApplyDb } from './schema';

export function listAliases(db: DejaApplyDb): Promise<CompanyAlias[]> {
  return db.companyAliases.toArray();
}

/**
 * "This is the same company": links the alias trees of both names at their roots, so no existing alias
 * is overwritten and no cycle is created. Returns null when the companies were already one.
 */
export async function addAlias(db: DejaApplyDb, nameA: string, nameB: string): Promise<CompanyAlias | null> {
  const keyA = normalizeCompany(nameA);
  const keyB = normalizeCompany(nameB);
  if (!keyA || !keyB) throw new Error('Enter both company names.');
  const alias = await db.transaction('rw', db.companyAliases, db.applications, async () => {
    const aliases = await db.companyAliases.toArray();
    const link = new CompanyResolver(aliases).link(keyA, keyB);
    if (!link) return null;
    const displayName = async (key: string) => {
      if (key === keyA) return nameA.trim();
      if (key === keyB) return nameB.trim();
      const app = await db.applications.where('companyKey').equals(key).first();
      return app?.company ?? aliases.find((a) => a.aliasKey === key)?.aliasName ?? key;
    };
    const record: CompanyAlias = {
      ...link,
      aliasName: await displayName(link.aliasKey),
      canonicalName: await displayName(link.canonicalKey),
    };
    await db.companyAliases.put(record);
    return record;
  });
  if (alias) await db.changed();
  return alias;
}

export async function removeAlias(db: DejaApplyDb, aliasKey: string): Promise<void> {
  await db.companyAliases.delete(aliasKey);
  await db.changed();
}
