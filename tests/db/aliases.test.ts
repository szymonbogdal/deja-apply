import { describe, expect, it } from 'vitest';
import { addAlias, listAliases, removeAlias } from '@/lib/db/aliases';
import { createApplication } from '@/lib/db/applications';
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
    await expect(addAlias(t.db, a, b)).rejects.toThrow();
  });
});

describe('removeAlias', () => {
  it('separates the companies again', async () => {
    await createApplication(t.db, { company: 'Ideamotive', title: 'Dev' });
    const alias = await addAlias(t.db, 'Hays', 'Ideamotive');
    await removeAlias(t.db, alias!.aliasKey);
    expect(await levels(['Hays'], 'Dev')).toEqual([null]);
  });
});
