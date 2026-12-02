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

/**
 * "This is a separate company": takes one name out of its alias tree. The names linked through it are re-linked
 * to its parent, or to each other when it was the root, so the rest of the company stays together.
 */
export async function separateCompany(db: DejaApplyDb, key: string): Promise<void> {
  const changed = await db.transaction('rw', db.companyAliases, async () => {
    const aliases = await db.companyAliases.toArray();
    const own = aliases.find((a) => a.aliasKey === key);
    const children = aliases.filter((a) => a.canonicalKey === key && a.aliasKey !== key);
    if (!own && children.length === 0) return false;
    await db.companyAliases.bulkDelete([key, ...children.map((a) => a.aliasKey)]);
    const parent = own
      ? { key: own.canonicalKey, name: own.canonicalName }
      : { key: children[0]!.aliasKey, name: children[0]!.aliasName };
    const relinked = children
      .filter((a) => a.aliasKey !== parent.key)
      .map((a) => ({ ...a, canonicalKey: parent.key, canonicalName: parent.name }));
    await db.companyAliases.bulkPut(relinked);
    return true;
  });
  if (changed) await db.changed();
}

/** Puts back all aliases exactly as they were: undo of linking or separating companies. */
export async function restoreAliases(db: DejaApplyDb, aliases: CompanyAlias[]): Promise<void> {
  await db.transaction('rw', db.companyAliases, async () => {
    await db.companyAliases.clear();
    await db.companyAliases.bulkPut(aliases);
  });
  await db.changed();
}
