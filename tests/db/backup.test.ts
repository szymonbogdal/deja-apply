// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import prototypeBackup from '../fixtures/prototype-backup.json';
import { addAlias, listAliases } from '@/lib/db/aliases';
import { createApplication, listApplications } from '@/lib/db/applications';
import { listPortals, planPortalImport, setLocalEntry } from '@/lib/config/layers';
import { BUILTIN_PORTALS } from '@/lib/config/portals';
import { exportBackup, importBackup, parseBackup } from '@/lib/db/backup';
import { matchLevels, useTestDb } from './test-db';

const t = useTestDb();
const fileOf = (fields: Record<string, unknown>) => ({ app: 'deja-apply', version: 1, applications: [], ...fields });
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

describe('backup from the prototype', () => {
  it('parses without warnings and keeps every field', () => {
    const { backup, warnings } = parseBackup(clone(prototypeBackup));
    expect(warnings).toEqual([]);
    expect(backup.applications).toEqual(prototypeBackup.applications);
    expect(backup.companyAliases).toEqual(prototypeBackup.companyAliases);
  });

  it('imports into an empty database and matches as before', async () => {
    const { backup } = parseBackup(clone(prototypeBackup));
    expect(await importBackup(t.db, backup, 'merge')).toEqual({ added: 7, updated: 0, aliases: 2 });
    const levels = await matchLevels(t.db, [
      { company: 'Rublon', title: 'Programista PHP Laravel' },
      // Through the alias Hays Poland → Ideamotive.
      { company: 'Hays Poland', title: 'Mid PHP Developer – e-commerce/SaaS' },
      { company: 'Comarch Healthcare S.A.', title: 'Senior C++ Developer (m/f/d)' },
      { company: 'Nordea', title: 'Java Developer' },
      { company: 'Comarch', title: 'Junior C++ Developer' },
      { company: 'Allegro', title: 'Senior C++ Developer' },
    ]);
    expect(levels).toEqual(['same-offer', 'same-offer', 'same-offer', 'same-company', 'same-company', null]);
  });

  it('recomputes keys that older normalization rules produced', () => {
    const file = clone(prototypeBackup);
    file.applications[0]!.companyKey = 'nordea bank abp sa oddzial w polsce';
    file.applications[0]!.titleKey = 'net developer';
    file.companyAliases[0]!.aliasKey = 'comarch s a';
    const { backup } = parseBackup(file);
    expect(backup.applications[0]!).toMatchObject({ companyKey: 'nordea bank abp', titleKey: 'dotnet developer' });
    expect(backup.companyAliases[0]!.aliasKey).toBe('comarch');
  });

  it('reads the portal config, which then overrides built-in sites only when the user chooses so', () => {
    const { portalConfig } = parseBackup(clone(prototypeBackup)).backup;
    expect(portalConfig).toEqual(prototypeBackup.portalConfig);
    const plan = planPortalImport(BUILTIN_PORTALS, {}, portalConfig!);
    expect(plan.map(({ domain, kind }) => [domain, kind])).toEqual([
      ['it.pracuj.pl', 'overrides-built-in'],
      ['justjoin.it', 'overrides-built-in'],
    ]);
  });

  it('marks an imported override of a built-in site as outdated', () => {
    const { portalConfig } = parseBackup(clone(prototypeBackup)).backup;
    const rows = listPortals(BUILTIN_PORTALS, { 'justjoin.it': portalConfig!['justjoin.it']! });
    expect(rows.find((row) => row.domain === 'justjoin.it')).toMatchObject({ source: 'modified', outdated: true });
  });
});

describe('export and import', () => {
  it('restores the same data after replace', async () => {
    await createApplication(t.db, {
      company: 'Foo',
      title: 'Bar',
      notes: 'n',
      salary: '10k',
      urls: ['https://a.com/1'],
    });
    await createApplication(t.db, { company: 'Baz', title: 'Qux', status: 'not-interested' });
    await addAlias(t.db, 'Foo', 'Foo Group');
    const before = { apps: await listApplications(t.db), aliases: await listAliases(t.db) };
    const portals = {
      ...setLocalEntry(BUILTIN_PORTALS, {}, 'pracuj.pl', { disabled: true }),
      'nofluffjobs.com': { card: 'closest:a[href*="/job/"]', title: 'h3', company: '.company' },
    };
    const file = clone(await exportBackup(t.db, portals));
    await createApplication(t.db, { company: 'Extra', title: 'Gone after replace' });
    const { backup, warnings } = parseBackup(file);
    expect(warnings).toEqual([]);
    expect(backup.portalConfig).toEqual(portals);
    expect(await importBackup(t.db, backup, 'replace')).toEqual({ added: 2, updated: 0, aliases: 1 });
    expect(await listApplications(t.db)).toEqual(before.apps);
    expect(await listAliases(t.db)).toEqual(before.aliases);
  });

  it('merge: keeps the newer version of a record and adds new ones', async () => {
    const app = await createApplication(t.db, { company: 'Foo', title: 'Bar' });
    const newer = { ...app, status: 'offer', updatedAt: '2999-01-01T00:00:00.000Z' };
    const fresh = { ...app, id: 'other-id', title: 'Other' };
    const { backup } = parseBackup(fileOf({ applications: [newer, fresh] }));
    expect(await importBackup(t.db, backup, 'merge')).toEqual({ added: 1, updated: 1, aliases: 0 });
    expect((await t.db.applications.get(app.id))?.status).toBe('offer');

    const older = { ...app, status: 'rejected', updatedAt: '2000-01-01T00:00:00.000Z' };
    const { backup: stale } = parseBackup(fileOf({ applications: [older] }));
    expect(await importBackup(t.db, stale, 'merge')).toEqual({ added: 0, updated: 0, aliases: 0 });
    expect((await t.db.applications.get(app.id))?.status).toBe('offer');
    expect(await listApplications(t.db)).toHaveLength(2);
  });

  it('merge: compares update times written in another format than ISO', async () => {
    const app = await createApplication(t.db, { company: 'Foo', title: 'Bar', status: 'interview' });
    const older = { ...app, status: 'rejected', updatedAt: 'Sat, 01 Jan 2000 00:00:00 GMT' };
    const { backup } = parseBackup(fileOf({ applications: [older] }));
    expect(await importBackup(t.db, backup, 'merge')).toEqual({ added: 0, updated: 0, aliases: 0 });
    expect(await t.db.applications.get(app.id)).toEqual(app);
  });

  it('merge: importing the same file twice changes nothing the second time', async () => {
    const { backup } = parseBackup(clone(prototypeBackup));
    await importBackup(t.db, backup, 'merge');
    expect(await importBackup(t.db, backup, 'merge')).toEqual({ added: 0, updated: 0, aliases: 0 });
    expect(await listAliases(t.db)).toHaveLength(2);
  });

  it('merge: aliases from the file neither detach existing companies nor create a cycle', async () => {
    await addAlias(t.db, 'A', 'B');
    // Stored as it is, a→c would replace a→b and detach B.
    const { backup } = parseBackup(fileOf({ companyAliases: [{ aliasKey: 'a', canonicalKey: 'c' }] }));
    expect((await importBackup(t.db, backup, 'merge')).aliases).toBe(1);
    // Stored as it is, b→a would make the cycle a→b→a.
    const { backup: reverse } = parseBackup(fileOf({ companyAliases: [{ aliasKey: 'b', canonicalKey: 'a' }] }));
    expect((await importBackup(t.db, reverse, 'merge')).aliases).toBe(0);
    await createApplication(t.db, { company: 'C', title: 'Dev' });
    const levels = await matchLevels(
      t.db,
      ['A', 'B', 'C'].map((company) => ({ company, title: 'Dev' })),
    );
    expect(levels).toEqual(['same-offer', 'same-offer', 'same-offer']);
  });

  it('notifies about the change', async () => {
    await importBackup(t.db, parseBackup(fileOf({})).backup, 'replace');
    expect(t.onChange).toHaveBeenCalledTimes(1);
  });
});

describe('parseBackup', () => {
  it.each([
    ['not an object', 'text'],
    ['null', null],
    ['an array', []],
    ['another app', { app: 'other', version: 1, applications: [] }],
    ['no app', { version: 1, applications: [] }],
    ['a newer version', { app: 'deja-apply', version: 2, applications: [] }],
    ['a version as text', { app: 'deja-apply', version: '1', applications: [] }],
    ['no applications', { app: 'deja-apply', version: 1 }],
    ['applications not a list', { app: 'job-tracker', version: 1, applications: {} }],
  ])('rejects a file with %s', (_, data) => {
    expect(() => parseBackup(data)).toThrow();
  });

  const base = { company: 'Foo', title: 'Dev', status: 'applied', appliedAt: '2026-10-01', urls: [] };

  it.each([
    ['no title', { company: 'Foo' }, 'no-name'],
    ['no company', { title: 'Dev' }, 'no-name'],
    ['a blank company', { ...base, company: '  ' }, 'no-name'],
    ['a title of gender markers only', { ...base, title: '(k/m)' }, 'no-name'],
    ['a company of symbols and no status or date', { company: '***', title: 'Dev' }, 'no-name'],
    ['a number for a title', { ...base, title: 42 }, 'no-name'],
    ['not an object', 'Foo – Dev', 'not-object'],
    ['null', null, 'not-object'],
  ])('skips a record with %s and says so', (_, record, problem) => {
    const { backup, warnings } = parseBackup(fileOf({ applications: [base, record] }));
    expect(backup.applications).toHaveLength(1);
    expect(warnings).toEqual([{ problem, record: 2 }]);
  });

  it.each([
    ['an unknown status', { status: 'bogus' }, { status: 'applied' }, 'unknown-status', 'bogus'],
    ['no status', { status: undefined }, { status: 'applied' }, 'no-status', undefined],
    ['a day that does not exist', { appliedAt: '2026-02-30' }, {}, 'invalid-date', '2026-02-30'],
    ['a timestamp for a date', { appliedAt: '2026-10-01T10:00:00Z' }, {}, 'invalid-date', '2026-10-01T10:00:00Z'],
    ['no date', { appliedAt: undefined }, {}, 'no-date', undefined],
  ])('imports a record with %s, with a warning', (_, change, expected, problem, value) => {
    const { backup, warnings } = parseBackup(fileOf({ applications: [{ ...base, ...change }] }));
    expect(backup.applications[0]!).toMatchObject(expected);
    expect(backup.applications[0]!.appliedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(warnings).toEqual([{ problem, record: 1, value }]);
  });

  it('cleans field values without warnings', () => {
    const { backup, warnings } = parseBackup(
      fileOf({
        applications: [
          {
            ...base,
            id: 'kept-id',
            urls: ['https://a.com/1?utm_source=x', 'https://www.a.com/1', 7, 'no url'],
            source: 'scraper',
            salary: 12000,
            notes: '  ',
            updatedAt: 'yesterday',
          },
        ],
      }),
    );
    expect(warnings).toEqual([]);
    expect(backup.applications[0]!).toMatchObject({ id: 'kept-id', urls: ['https://a.com/1'], source: 'manual' });
    expect(backup.applications[0]!.salary).toBeUndefined();
    expect(backup.applications[0]!.notes).toBeUndefined();
    expect(Date.parse(backup.applications[0]!.updatedAt)).not.toBeNaN();
  });

  it.each([
    ['no keys', {}],
    ['an empty key', { aliasKey: '', canonicalKey: 'b' }],
    ['a company aliased to itself', { aliasKey: 'acme', canonicalKey: 'acme' }],
    [
      'names that normalize to one company',
      { aliasKey: 'x', canonicalKey: 'y', aliasName: 'Acme', canonicalName: 'ACME S.A.' },
    ],
    ['a name of symbols only', { aliasKey: 'x', canonicalKey: 'y', aliasName: '***', canonicalName: 'Acme' }],
    ['not an object', 'a → b'],
  ])('skips an alias with %s and says so', (_, alias) => {
    const { backup, warnings } = parseBackup(fileOf({ companyAliases: [alias] }));
    expect(backup.companyAliases).toEqual([]);
    expect(warnings).toEqual([{ problem: 'invalid-alias', record: 1 }]);
  });

  it('accepts a file without aliases or site configs', () => {
    const { backup, warnings } = parseBackup(fileOf({}));
    expect(backup.companyAliases).toEqual([]);
    expect(backup.portalConfig).toBeUndefined();
    expect(warnings).toEqual([]);
  });

  it('keeps valid site configs and warns about the others', () => {
    const valid = { card: '.offer', title: 'h3', company: 'p' };
    const { backup, warnings } = parseBackup(
      fileOf({
        portalConfig: {
          'rocketjobs.pl': valid,
          'bulldogjob.pl': { ...valid, title: 'h3::before[' },
          'justjoin.it/offers': valid,
        },
      }),
    );
    expect(backup.portalConfig).toEqual({ 'rocketjobs.pl': valid });
    expect(warnings).toEqual([
      { problem: 'site-config', error: '"bulldogjob.pl": "title": invalid CSS selector "h3::before[".' },
      {
        problem: 'site-config',
        error: '"justjoin.it/offers": the key must be a bare domain, e.g. "justjoin.it", without https:// or a path.',
      },
    ]);
  });

  it('warns about site configs that are not an object', () => {
    const { backup, warnings } = parseBackup(fileOf({ portalConfig: ['justjoin.it'] }));
    expect(backup.portalConfig).toEqual({});
    expect(warnings).toEqual([{ problem: 'site-config', error: 'must be an object: { "domain": { … } }.' }]);
  });
});
