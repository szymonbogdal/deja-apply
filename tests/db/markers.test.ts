import { describe, expect, it } from 'vitest';
import { createApplication, listApplications } from '@/lib/db/applications';
import { addAlias } from '@/lib/db/aliases';
import { importPortalMarkers, type MarkedOffer } from '@/lib/db/markers';
import type { CalendarDate } from '@/lib/dates';
import { useTestDb } from './test-db';

const t = useTestDb();
const thresholds = { high: 0.8, low: 0.6 };
const run = (offers: MarkedOffer[]) => importPortalMarkers(t.db, offers, thresholds);

async function onlyApplication() {
  const apps = await listApplications(t.db);
  expect(apps).toHaveLength(1);
  return apps[0]!;
}

const ideamotive: MarkedOffer = {
  company: 'Ideamotive',
  title: 'Mid PHP Developer (k/m) - e-commerce / SaaS',
  url: 'https://www.pracuj.pl/praca/mid-php-developer,oferta,1004412345',
};

describe('importPortalMarkers', () => {
  it('saves a marked offer as a portal-marker application with the detection date', async () => {
    expect(await run([ideamotive])).toEqual({ created: 1, updated: 0 });
    const app = await onlyApplication();
    expect(app).toMatchObject({ company: 'Ideamotive', source: 'portal-marker', urls: [ideamotive.url] });
    expect(app.notes).toMatch(/did not show the application date/);
    expect(t.onChange).toHaveBeenCalledTimes(1);
  });

  it('uses the date from the marker', async () => {
    await run([{ ...ideamotive, appliedAt: '2026-10-01' as CalendarDate }]);
    const app = await onlyApplication();
    expect(app.appliedAt).toBe('2026-10-01');
    expect(app.notes).not.toMatch(/did not show/);
  });

  it('says the date is approximate when the marker gave it roughly', async () => {
    await run([
      { ...ideamotive, appliedAt: '2026-10-25' as CalendarDate, approximateDate: 'Zaaplikowano miesiąc temu' },
    ]);
    const app = await onlyApplication();
    expect(app.appliedAt).toBe('2026-10-25');
    expect(app.notes).toMatch(/"Zaaplikowano miesiąc temu", so the date is approximate/);
  });

  it('creates no duplicates on repeated scans of the same list', async () => {
    const other = {
      company: 'Rublon sp. z o.o.',
      title: 'Programista PHP',
      url: 'https://www.pracuj.pl/praca/p,oferta,2',
    };
    expect(await run([ideamotive, other, ideamotive])).toEqual({ created: 2, updated: 0 });
    t.onChange.mockClear();
    for (let scan = 0; scan < 3; scan++) expect(await run([other, ideamotive])).toEqual({ created: 0, updated: 0 });
    expect(await listApplications(t.db)).toHaveLength(2);
    expect(t.onChange).not.toHaveBeenCalled();
  });

  it.each([
    ['tracking parameters in the URL', { url: `${ideamotive.url}?s=abc&searchId=1` }],
    ['no URL', { url: undefined }],
    ['company with a legal form', { company: 'IDEAMOTIVE sp. z o.o.' }],
    ['title with other separators', { title: 'Mid PHP Developer (K/M/N), e-commerce / SaaS' }],
    ['the date shown on a later scan', { appliedAt: '2026-10-01' as CalendarDate }],
  ])('treats the same offer as known despite %s', async (_, change) => {
    await run([ideamotive]);
    expect(await run([{ ...ideamotive, ...change }])).toEqual({ created: 0, updated: 0 });
    expect(await listApplications(t.db)).toHaveLength(1);
  });

  it('only adds the URL to an application saved by hand, keeping its source and date', async () => {
    const saved = await createApplication(t.db, {
      company: 'Ideamotive',
      title: 'Mid PHP Developer (k/m), e-commerce / SaaS',
      appliedAt: '2026-09-15' as CalendarDate,
      urls: ['https://justjoin.it/job-offer/ideamotive-mid-php-developer'],
    });
    expect(await run([ideamotive])).toEqual({ created: 0, updated: 1 });
    const app = await onlyApplication();
    expect(app).toMatchObject({ id: saved.id, source: 'manual', appliedAt: '2026-09-15' });
    expect(app.urls).toEqual([...saved.urls, ideamotive.url]);
  });

  it('keeps one record for an offer marked on two portals under different company names', async () => {
    const title = 'Fullstack Developer – PHP / React (K/M/N)';
    await run([{ company: 'RANDLAB SOFTWARE sp. z o.o.', title, url: 'https://www.pracuj.pl/praca/f,oferta,1' }]);
    expect(await run([{ company: 'Randlab', title, url: 'https://justjoin.it/job-offer/randlab-fullstack' }])).toEqual({
      created: 0,
      updated: 1,
    });
    expect((await onlyApplication()).urls).toHaveLength(2);
  });

  it('follows company aliases', async () => {
    await createApplication(t.db, { company: 'Ideamotive', title: 'Mid PHP Developer e-commerce SaaS' });
    await addAlias(t.db, 'Hays Poland', 'Ideamotive');
    expect(await run([{ ...ideamotive, company: 'Hays Poland' }])).toEqual({ created: 0, updated: 1 });
  });

  it.each([
    ['another company with the same title', { company: 'Idea Motive Labs' }],
    ['another seniority', { title: 'Senior PHP Developer (k/m) - e-commerce / SaaS' }],
    ['a different role at the same company', { title: 'QA Engineer' }],
  ])('saves %s as a separate application', async (_, change) => {
    await run([ideamotive]);
    expect(await run([{ ...ideamotive, url: undefined, ...change }])).toEqual({ created: 1, updated: 0 });
    expect(await listApplications(t.db)).toHaveLength(2);
  });

  it('turns an offer marked as not interested into the application, keeping its notes', async () => {
    const skipped = await createApplication(t.db, {
      company: 'IDEAMOTIVE sp. z o.o.',
      title: 'Mid PHP Developer (k/m), e-commerce / SaaS',
      status: 'not-interested',
      appliedAt: '2026-09-15' as CalendarDate,
      notes: 'Too far from home',
    });
    t.onChange.mockClear();
    expect(await run([{ ...ideamotive, appliedAt: '2026-10-01' as CalendarDate }])).toEqual({ created: 0, updated: 1 });
    const app = await onlyApplication();
    expect(app).toMatchObject({
      id: skipped.id,
      status: 'applied',
      source: 'portal-marker',
      appliedAt: '2026-10-01',
      urls: [ideamotive.url],
    });
    expect(app.notes).toMatch(/^Too far from home\n\nSaved automatically/);
    expect(t.onChange).toHaveBeenCalledTimes(1);
    expect(await run([ideamotive, ideamotive])).toEqual({ created: 0, updated: 0 });
  });

  it.each([
    ['a likely-same title', 'Mid PHP Developer (k/m)'],
    ['another title at the same company', 'QA Engineer'],
  ])('keeps an offer marked as not interested apart from %s', async (_, title) => {
    await createApplication(t.db, { company: 'Ideamotive', title, status: 'not-interested' });
    expect(await run([ideamotive])).toEqual({ created: 1, updated: 0 });
    const statuses = (await listApplications(t.db)).map((app) => app.status).sort();
    expect(statuses).toEqual(['applied', 'not-interested']);
  });

  it.each([
    ['no company', { company: '' }],
    ['a company of symbols', { company: '—' }],
    ['no title', { title: ' ' }],
    ['a title of gender markers only', { title: '(k/m)' }],
  ])('skips an offer with %s, which would be imported on every scan', async (_, change) => {
    expect(await run([{ ...ideamotive, ...change }])).toEqual({ created: 0, updated: 0 });
    expect(await listApplications(t.db)).toEqual([]);
    expect(t.onChange).not.toHaveBeenCalled();
  });
});
