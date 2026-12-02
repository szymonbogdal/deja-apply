import { today, type CalendarDate } from '../dates';
import { normalizeCompany, normalizeTitle } from '../matching/normalize';
import type { Application, Source, Status } from '../matching/types';
import { cleanUrl, urlKey } from '../matching/url';
import type { DejaApplyDb } from './schema';

export interface ApplicationInput {
  company: string;
  title: string;
  status?: Status;
  appliedAt?: CalendarDate;
  urls?: string[];
  source?: Source;
  salary?: string;
  notes?: string;
}

const cleanText = (text: string) => text.replace(/\s+/g, ' ').trim();

const optionalText = (value: string | undefined) => (value === undefined ? undefined : value.trim() || undefined);

export function mergeUrls(existing: string[], added: string[]): string[] {
  const out = [...existing];
  const keys = new Set(existing.map((u) => urlKey(u)));
  for (const raw of added) {
    const cleaned = cleanUrl(raw.trim());
    const key = cleaned && urlKey(cleaned);
    if (cleaned && key && !keys.has(key)) {
      out.push(cleaned);
      keys.add(key);
    }
  }
  return out;
}

function keysOrThrow(company: string, title: string): Pick<Application, 'companyKey' | 'titleKey'> {
  const companyKey = normalizeCompany(company);
  const titleKey = normalizeTitle(title);
  if (!companyKey || !titleKey) throw new Error('Company and job title must contain letters or digits.');
  return { companyKey, titleKey };
}

export function buildApplication(input: ApplicationInput, now = new Date()): Application {
  const company = cleanText(input.company);
  const title = cleanText(input.title);
  return {
    id: crypto.randomUUID(),
    company,
    title,
    ...keysOrThrow(company, title),
    status: input.status ?? 'applied',
    appliedAt: input.appliedAt ?? today(now),
    urls: mergeUrls([], input.urls ?? []),
    source: input.source ?? 'manual',
    salary: optionalText(input.salary),
    notes: optionalText(input.notes),
    updatedAt: now.toISOString(),
  };
}

export async function createApplication(db: DejaApplyDb, input: ApplicationInput): Promise<Application> {
  const app = buildApplication(input);
  await db.applications.add(app);
  await db.changed();
  return app;
}

async function modifyApplication(
  db: DejaApplyDb,
  id: string,
  change: (app: Application) => Application,
): Promise<Application> {
  const updated = await db.transaction('rw', db.applications, async () => {
    const app = await db.applications.get(id);
    if (!app) throw new Error('Application not found.');
    const next = { ...change(app), updatedAt: new Date().toISOString() };
    await db.applications.put(next);
    return next;
  });
  await db.changed();
  return updated;
}

export function updateApplication(db: DejaApplyDb, id: string, patch: Partial<ApplicationInput>): Promise<Application> {
  return modifyApplication(db, id, (app) => {
    const company = patch.company === undefined ? app.company : cleanText(patch.company);
    const title = patch.title === undefined ? app.title : cleanText(patch.title);
    return {
      ...app,
      company,
      title,
      ...keysOrThrow(company, title),
      status: patch.status ?? app.status,
      appliedAt: patch.appliedAt ?? app.appliedAt,
      urls: patch.urls === undefined ? app.urls : mergeUrls([], patch.urls),
      source: patch.source ?? app.source,
      salary: patch.salary === undefined ? app.salary : optionalText(patch.salary),
      notes: patch.notes === undefined ? app.notes : optionalText(patch.notes),
    };
  });
}

export async function setStatus(db: DejaApplyDb, ids: string[], status: Status): Promise<void> {
  const updatedAt = new Date().toISOString();
  await db.transaction('rw', db.applications, async () => {
    const apps = await db.applications.bulkGet(ids);
    const changed = apps.filter((app) => app && app.status !== status) as Application[];
    await db.applications.bulkPut(changed.map((app) => ({ ...app, status, updatedAt })));
  });
  await db.changed();
}

export function applyAgain(
  db: DejaApplyDb,
  id: string,
  url: string | undefined,
  now = new Date(),
): Promise<Application> {
  return modifyApplication(db, id, (app) => ({
    ...app,
    status: 'applied',
    appliedAt: today(now),
    urls: url ? mergeUrls(app.urls, [url]) : app.urls,
    notes: [app.notes, `Applied before on ${app.appliedAt}.`].filter(Boolean).join('\n\n'),
  }));
}

/** Puts back records exactly as they were, with the same ids: undo of an edit or a deletion. */
export async function restoreApplications(db: DejaApplyDb, apps: Application[]): Promise<void> {
  await db.applications.bulkPut(apps);
  await db.changed();
}

export function addUrlToApplication(db: DejaApplyDb, id: string, url: string): Promise<Application> {
  return modifyApplication(db, id, (app) => ({ ...app, urls: mergeUrls(app.urls, [url]) }));
}

export async function deleteApplication(db: DejaApplyDb, id: string): Promise<void> {
  await db.applications.delete(id);
  await db.changed();
}

const byAppliedAtDesc = (a: Application, b: Application) =>
  b.appliedAt.localeCompare(a.appliedAt) || b.updatedAt.localeCompare(a.updatedAt);

export async function listApplications(db: DejaApplyDb): Promise<Application[]> {
  return (await db.applications.toArray()).sort(byAppliedAtDesc);
}
