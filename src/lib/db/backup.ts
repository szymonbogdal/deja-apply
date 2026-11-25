import type { LocalPortals } from '../config/layers';
import { parseLocalPortals } from '../config/validate';
import { parseCalendarDate, today } from '../dates';
import { CompanyResolver } from '../matching/aliases';
import { normalizeCompany } from '../matching/normalize';
import { STATUSES, type Application, type CompanyAlias } from '../matching/types';
import { sanitizeSettings, type Settings } from '../settings/settings';
import { buildApplication, listApplications } from './applications';
import type { DejaApplyDb } from './schema';

export interface Backup {
  app: 'deja-apply';
  version: 1;
  exportedAt: string;
  applications: Application[];
  companyAliases: CompanyAlias[];
  settings?: Settings;
  portalConfig?: LocalPortals;
}

const BACKUP_APPS = new Set(['deja-apply', 'job-tracker']);

export async function exportBackup(db: DejaApplyDb, settings: Settings, portals: LocalPortals): Promise<Backup> {
  return {
    app: 'deja-apply',
    version: 1,
    exportedAt: new Date().toISOString(),
    applications: await listApplications(db),
    companyAliases: await db.companyAliases.toArray(),
    settings,
    portalConfig: portals,
  };
}

type Fields = Partial<Record<keyof Application, unknown>>;

const text = (value: unknown) => (typeof value === 'string' ? value : undefined);

/** Builds the record again, so keys follow the current normalization rules rather than those of the file. */
function parseApplication(raw: Fields, now: Date, warn: (problem: string) => void): Application | null {
  const company = text(raw.company);
  const title = text(raw.title);
  if (!company?.trim() || !title?.trim()) {
    warn('missing company or job title, skipped');
    return null;
  }
  const status = STATUSES.find((s) => s === raw.status);
  if (!status) warn(`unknown status "${String(raw.status)}", set to "applied"`);
  const appliedAt = parseCalendarDate(text(raw.appliedAt) ?? '');
  if (!appliedAt) warn(`invalid application date "${String(raw.appliedAt)}", set to today`);
  let app: Application;
  try {
    app = buildApplication(
      {
        company,
        title,
        status,
        appliedAt: appliedAt ?? today(now),
        urls: Array.isArray(raw.urls) ? raw.urls.filter((u) => typeof u === 'string') : [],
        source: raw.source === 'portal-marker' ? 'portal-marker' : 'manual',
        salary: text(raw.salary),
        notes: text(raw.notes),
      },
      now,
    );
  } catch {
    warn('company or job title without letters or digits, skipped');
    return null;
  }
  const id = text(raw.id);
  const updatedAt = text(raw.updatedAt);
  if (id) app.id = id;
  if (updatedAt && !Number.isNaN(Date.parse(updatedAt))) app.updatedAt = updatedAt;
  return app;
}

function parseAlias(raw: Partial<Record<keyof CompanyAlias, unknown>>): CompanyAlias | null {
  const aliasName = text(raw.aliasName);
  const canonicalName = text(raw.canonicalName);
  // Names, when present, give keys under the current normalization rules.
  const aliasKey = aliasName ? normalizeCompany(aliasName) : text(raw.aliasKey);
  const canonicalKey = canonicalName ? normalizeCompany(canonicalName) : text(raw.canonicalKey);
  if (!aliasKey || !canonicalKey || aliasKey === canonicalKey) return null;
  return { aliasKey, canonicalKey, aliasName, canonicalName };
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object';

/** Checks a backup file before import. Problems with single records become warnings, not errors. */
export function parseBackup(data: unknown): { backup: Backup; warnings: string[] } {
  if (!isObject(data) || !BACKUP_APPS.has(data.app as string)) throw new Error('This is not a DejaApply backup.');
  if (data.version !== 1) throw new Error(`Unsupported backup version: ${String(data.version)}.`);
  if (!Array.isArray(data.applications)) throw new Error('The backup has no list of applications.');

  const now = new Date();
  const warnings: string[] = [];
  const applications: Application[] = [];
  data.applications.forEach((item: unknown, i) => {
    const warn = (problem: string) => warnings.push(`Application ${i + 1}: ${problem}.`);
    const app = isObject(item) ? parseApplication(item, now, warn) : (warn('not an object, skipped'), null);
    if (app) applications.push(app);
  });

  const companyAliases: CompanyAlias[] = [];
  const rawAliases: unknown[] = Array.isArray(data.companyAliases) ? data.companyAliases : [];
  rawAliases.forEach((item, i) => {
    const alias = isObject(item) ? parseAlias(item) : null;
    if (alias) companyAliases.push(alias);
    else warnings.push(`Company alias ${i + 1}: invalid, skipped.`);
  });

  let portalConfig: LocalPortals | undefined;
  if (data.portalConfig !== undefined) {
    const parsed = parseLocalPortals(data.portalConfig);
    portalConfig = parsed.portals;
    warnings.push(...parsed.errors.map((error) => `Site configs: ${error}`));
  }

  return {
    backup: {
      app: 'deja-apply',
      version: 1,
      exportedAt: text(data.exportedAt) ?? '',
      applications,
      companyAliases,
      settings: data.settings === undefined ? undefined : sanitizeSettings(data.settings),
      portalConfig,
    },
    warnings,
  };
}

/**
 * `merge` keeps the newer version (by `updatedAt`) of a record with the same id and adds the rest;
 * `replace` clears the database first.
 */
export async function importBackup(
  db: DejaApplyDb,
  backup: Backup,
  mode: 'merge' | 'replace',
): Promise<{ added: number; updated: number; aliases: number }> {
  const result = await db.transaction('rw', db.applications, db.companyAliases, async () => {
    if (mode === 'replace') {
      await db.applications.clear();
      await db.companyAliases.clear();
    }
    let added = 0;
    let updated = 0;
    for (const app of backup.applications) {
      const existing = await db.applications.get(app.id);
      if (!existing) added++;
      else if (app.updatedAt > existing.updatedAt) updated++;
      else continue;
      await db.applications.put(app);
    }
    // Aliases from the file are linked like a manual "same company", so existing links are never
    // overwritten. Storing the records as they are could detach a company or create a cycle.
    const resolver = new CompanyResolver(await db.companyAliases.toArray());
    let aliases = 0;
    for (const alias of backup.companyAliases) {
      const link = resolver.link(alias.aliasKey, alias.canonicalKey);
      if (!link) continue;
      const direct = link.aliasKey === alias.aliasKey && link.canonicalKey === alias.canonicalKey;
      const names = direct ? { aliasName: alias.aliasName, canonicalName: alias.canonicalName } : {};
      await db.companyAliases.put({ ...link, ...names });
      aliases++;
    }
    return { added, updated, aliases };
  });
  await db.changed();
  return result;
}
