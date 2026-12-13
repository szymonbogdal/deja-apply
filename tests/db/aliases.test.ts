import { describe, expect, it } from 'vitest';
import { addAlias, listAliases, separateCompany } from '@/lib/db/aliases';
import { createApplication } from '@/lib/db/applications';
import { CompanyResolver } from '@/lib/matching/aliases';
import { matchLevels, useTestDb } from './test-db';

const t = useTestDb();
const levels = (companies: string[], title: string) =>
  matchLevels(
    t.db,
    companies.map((company) => ({ company, title })),
  );

describe('addAlias', () => {
  it('makes offers of one company match applications of the other', async () => {
    await createApplication(t.db, { company: 'Ideamotive', title: 'Mid PHP Developer' });
    expect(await addAlias(t.db, 'Hays Poland Sp. z o.o.', 'Ideamotive')).toEqual({
      aliasKey: 'hays poland',
      canonicalKey: 'ideamotive',
      aliasName: 'Hays Poland Sp. z o.o.',
      canonicalName: 'Ideamotive',
    });
    expect(await levels(['Hays Poland', 'Michael Page'], 'Mid PHP Developer')).toEqual(['same-offer', null]);
    expect(t.onChange).toHaveBeenCalledTimes(2);
  });

  it('joins a third company without detaching the first two', async () => {
    await createApplication(t.db, { company: 'Ideamotive', title: 'Mid PHP Developer' });
    await addAlias(t.db, 'Hays Poland', 'Ideamotive');
    await addAlias(t.db, 'Hays Poland', 'Michael Page');
    expect(await listAliases(t.db)).toHaveLength(2);
    expect(await levels(['Ideamotive', 'Hays Poland', 'Michael Page'], 'Mid PHP Developer')).toEqual([
      'same-offer',
      'same-offer',
      'same-offer',
    ]);
  });

  it('names the stored link after the companies when it joins other names than typed', async () => {
    await createApplication(t.db, { company: 'Ideamotive S.A.', title: 'Dev' });
    await addAlias(t.db, 'Hays', 'Ideamotive');
    const link = await addAlias(t.db, 'Hays', 'Antal');
    expect(link).toMatchObject({ aliasKey: 'ideamotive', aliasName: 'Ideamotive S.A.', canonicalName: 'Antal' });
  });

  it('names a joined company without applications after the name it was linked under', async () => {
    await addAlias(t.db, 'Acme Sp. z o.o.', 'ACME Group');
    const link = await addAlias(t.db, 'Acme Polska', 'Acme Sp. z o.o.');
    expect(link).toMatchObject({ canonicalKey: 'acme group', canonicalName: 'ACME Group' });
  });

  it.each([
    ['the same name twice', 'A', 'A', 0],
    ['names that normalize to the same key', 'Comarch S.A.', 'COMARCH sp. z o.o.', 0],
    ['an existing alias', 'B', 'A', 1],
    ['the reverse of an existing alias', 'A', 'B', 1],
  ])('changes nothing for companies already joined: %s', async (_, a, b, before) => {
    if (before) await addAlias(t.db, 'A', 'B');
    t.onChange.mockClear();
    expect(await addAlias(t.db, a, b)).toBeNull();
    expect(await listAliases(t.db)).toHaveLength(before);
    expect(t.onChange).not.toHaveBeenCalled();
  });

  it.each([
    ['', 'Foo'],
    ['Foo', '  '],
  ])('rejects an empty name: "%s", "%s"', async (a, b) => {
    await expect(addAlias(t.db, a, b)).rejects.toMatchObject({ problem: 'no-company-names' });
  });
});

describe('separateCompany', () => {
  const groups = async (keys: string[]) => {
    const resolver = new CompanyResolver(await listAliases(t.db));
    const byRoot = new Map<string, string[]>();
    for (const key of keys) byRoot.set(resolver.root(key), [...(byRoot.get(resolver.root(key)) ?? []), key]);
    const sorted = [...byRoot.values()].map((group) => group.sort());
    return sorted.sort((a, b) => b.length - a.length || a[0]!.localeCompare(b[0]!));
  };
  const link = (pairs: [string, string][]) =>
    t.db.companyAliases.bulkPut(pairs.map(([aliasKey, canonicalKey]) => ({ aliasKey, canonicalKey })));

  it.each<[string, [string, string][], string, string[][]]>([
    ['a name linked to the main one', [['a', 'b']], 'a', [['a'], ['b']]],
    ['the main name of two', [['a', 'b']], 'b', [['a'], ['b']]],
    [
      'a name in the middle of a chain',
      [
        ['a', 'b'],
        ['b', 'c'],
      ],
      'b',
      [['a', 'c'], ['b']],
    ],
    [
      'the main name of three',
      [
        ['a', 'c'],
        ['b', 'c'],
      ],
      'c',
      [['a', 'b'], ['c']],
    ],
    [
      'the main name of a deeper tree',
      [
        ['a', 'c'],
        ['b', 'c'],
        ['d', 'a'],
        ['e', 'b'],
      ],
      'c',
      [['a', 'b', 'd', 'e'], ['c']],
    ],
    [
      'a name with names linked to it',
      [
        ['a', 'c'],
        ['b', 'a'],
        ['d', 'a'],
      ],
      'a',
      [['b', 'c', 'd'], ['a']],
    ],
    [
      'a leaf of a deeper tree',
      [
        ['a', 'c'],
        ['b', 'c'],
        ['d', 'a'],
      ],
      'd',
      [['a', 'b', 'c'], ['d']],
    ],
    [
      'a name in a cycle of data changed by hand',
      [
        ['a', 'b'],
        ['b', 'a'],
      ],
      'a',
      [['a'], ['b']],
    ],
    [
      'a name in a longer cycle',
      [
        ['a', 'b'],
        ['b', 'c'],
        ['c', 'a'],
      ],
      'b',
      [['a', 'c'], ['b']],
    ],
  ])('takes out %s and keeps the rest together', async (_, pairs, key, expected) => {
    await link(pairs);
    await separateCompany(t.db, key);
    const keys = [...new Set(pairs.flat())];
    expect(await groups(keys)).toEqual(expected);
  });

  it('leaves other companies alone', async () => {
    await link([
      ['a', 'b'],
      ['x', 'y'],
    ]);
    await separateCompany(t.db, 'a');
    expect(await groups(['a', 'b', 'x', 'y'])).toEqual([['x', 'y'], ['a'], ['b']]);
  });

  it('keeps the names of the links it moves', async () => {
    await createApplication(t.db, { company: 'Ideamotive', title: 'Dev' });
    await addAlias(t.db, 'Hays Poland', 'Ideamotive');
    await addAlias(t.db, 'Antal', 'Hays Poland');
    await separateCompany(t.db, 'hays poland');
    expect(await listAliases(t.db)).toEqual([
      { aliasKey: 'antal', canonicalKey: 'ideamotive', aliasName: 'Antal', canonicalName: 'Ideamotive' },
    ]);
    expect(await levels(['Antal', 'Hays Poland'], 'Dev')).toEqual(['same-offer', null]);
  });

  it('changes nothing for a name without aliases', async () => {
    await link([['a', 'b']]);
    t.onChange.mockClear();
    await separateCompany(t.db, 'c');
    expect(await listAliases(t.db)).toHaveLength(1);
    expect(t.onChange).not.toHaveBeenCalled();
  });
});
