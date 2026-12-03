import { namePair, type Company, type CompanyName } from '@/lib/companies/companies';
import { addAlias, listAliases, restoreAliases, separateCompany } from '@/lib/db/aliases';
import { t } from '@/platform/i18n';
import { markDifferentCompanies } from '@/platform/storage';
import { db } from '../data';
import type { Change } from '../toast';

export async function joinCompany(name: string, company: Company): Promise<Change | string> {
  const before = await listAliases(db);
  if (!(await addAlias(db, name, company.name))) return t('companyAlreadyJoined');
  return { text: t('companyJoined', name, company.name), undo: () => restoreAliases(db, before) };
}

export async function leaveCompany(name: CompanyName, company: Company): Promise<Change> {
  const before = await listAliases(db);
  await separateCompany(db, name.key);
  const other = company.names.find((n) => n.key !== name.key);
  if (other) await markDifferentCompanies(namePair(name.key, other.key));
  return { text: t('companySeparated', name.name), undo: () => restoreAliases(db, before) };
}
