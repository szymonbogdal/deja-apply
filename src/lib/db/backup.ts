import type { LocalPortals } from '../config/layers';
import { parseLocalPortals } from '../config/validate';
import { parseCalendarDate, today } from '../dates';
import { CompanyResolver } from '../matching/aliases';
import { normalizeCompany, normalizeTitle } from '../matching/normalize';
import { STATUSES, type Application, type CompanyAlias } from '../matching/types';
import { buildApplication, listApplications } from './applications';
import type { DejaApplyDb } from './schema';

export interface Backup {
  app: 'deja-apply';
  version: 1;
  exportedAt: string;
  applications: Application[];
  companyAliases: CompanyAlias[];
  portalConfig?: LocalPortals;
}

const BACKUP_APPS = new Set(['deja-apply', 'job-tracker']);

type RecordProblem =
  'not-object' | 'no-name' | 'no-status' | 'unknown-status' | 'no-date' | 'invalid-date' | 'invalid-alias';

export type BackupWarning =
  { problem: RecordProblem; record: number; value?: string } | { problem: 'site-config'; error: string };

export async function exportBackup(db: DejaApplyDb, portals: LocalPortals): Promise<Backup> {
  return {
    app: 'deja-apply',
    version: 1,
    exportedAt: new Date().toISOString(),
    applications: await listApplications(db),
    companyAliases: await db.companyAliases.toArray(),
    portalConfig: portals,
  };
}

type Fields = Partial<Record<keyof Application, unknown>>;

const text = (value: unknown) => (typeof value === 'string' ? value : undefined);

/** Builds the record again, so keys follow the current normalization rules rather than those of the file. */
function parseApplication(
  raw: Fields,
  now: Date,
  warn: (problem: RecordProblem, value?: string) => void,
): Application | null {
  const company = text(raw.company) ?? '';
  const title = text(raw.title) ?? '';
  if (!normalizeCompany(company) || !normalizeTitle(title)) {
    warn('no-name');
    return null;
  }
  const status = STATUSES.find((s) => s === raw.status);
  if (raw.status === undefined) warn('no-status');
  else if (!status) warn('unknown-status', String(raw.status));
  const appliedAt = parseCalendarDate(text(raw.appliedAt) ?? '');
  if (raw.appliedAt === undefined) warn('no-date');
  else if (!appliedAt) warn('invalid-date', String(raw.appliedAt));
  const app = buildApplication(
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
  const id = text(raw.id);
  const updatedAt = text(raw.updatedAt);
  if (id) app.id = id;
  if (updatedAt && !Number.isNaN(Date.parse(updatedAt))) app.updatedAt = new Date(updatedAt).toISOString();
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

type BackupProblem = 'not-backup' | 'unsupported-version' | 'no-applications';

export class BackupError extends Error {
  constructor(
    readonly problem: BackupProblem,
    readonly version?: unknown,
  ) {
    super(`Invalid backup: ${problem}`);
  }
}

export function parseBackup(data: unknown): { backup: Backup; warnings: BackupWarning[] } {
  if (!isObject(data) || !BACKUP_APPS.has(data.app as string)) throw new BackupError('not-backup');
  if (data.version !== 1) throw new BackupError('unsupported-version', data.version);
  if (!Array.isArray(data.applications)) throw new BackupError('no-applications');

  const now = new Date();
  const warnings: BackupWarning[] = [];
  const applications: Application[] = [];
  data.applications.forEach((item: unknown, i) => {
    const warn = (problem: RecordProblem, value?: string) => warnings.push({ problem, record: i + 1, value });
    const app = isObject(item) ? parseApplication(item, now, warn) : (warn('not-object'), null);
    if (app) applications.push(app);
  });

  const companyAliases: CompanyAlias[] = [];
  const rawAliases: unknown[] = Array.isArray(data.companyAliases) ? data.companyAliases : [];
  rawAliases.forEach((item, i) => {
    const alias = isObject(item) ? parseAlias(item) : null;
    if (alias) companyAliases.push(alias);
    else warnings.push({ problem: 'invalid-alias', record: i + 1 });
  });

  let portalConfig: LocalPortals | undefined;
  if (data.portalConfig !== undefined) {
    const parsed = parseLocalPortals(data.portalConfig);
    portalConfig = parsed.portals;
    warnings.push(...parsed.errors.map((error) => ({ problem: 'site-config' as const, error })));
  }

  return {
    backup: {
      app: 'deja-apply',
      version: 1,
      exportedAt: text(data.exportedAt) ?? '',
      applications,
      companyAliases,
      portalConfig,
    },
    warnings,
  };
}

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
