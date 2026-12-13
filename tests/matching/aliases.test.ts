import { describe, expect, it } from 'vitest';
import { CompanyResolver } from '@/lib/matching/aliases';

const alias = (aliasKey: string, canonicalKey: string) => ({ aliasKey, canonicalKey });

const same = (r: CompanyResolver, a: string, b: string) => r.root(a) === r.root(b);

describe('CompanyResolver', () => {
  it('treats a company without aliases as its own root', () => {
    const r = new CompanyResolver([]);
    expect(r.root('acme')).toBe('acme');
    expect(same(r, 'acme', 'acme')).toBe(true);
    expect(same(r, 'acme', 'globex')).toBe(false);
  });

  it('joins companies through a chain of aliases in any direction', () => {
    const r = new CompanyResolver([alias('a', 'b'), alias('c', 'b'), alias('b', 'd'), alias('e', 'c')]);
    for (const key of ['a', 'b', 'c', 'd', 'e']) expect(r.root(key)).toBe('d');
    expect(same(r, 'a', 'e')).toBe(true);
  });

  it('keeps separate groups apart', () => {
    const r = new CompanyResolver([alias('hays', 'ideamotive'), alias('antal', 'rublon')]);
    expect(same(r, 'hays', 'ideamotive')).toBe(true);
    expect(same(r, 'antal', 'rublon')).toBe(true);
    expect(same(r, 'hays', 'antal')).toBe(false);
    expect(same(r, 'ideamotive', 'rublon')).toBe(false);
  });

  it('ignores self-references and empty keys', () => {
    const r = new CompanyResolver([alias('a', 'a'), alias('', 'a'), alias('b', '')]);
    expect(r.root('a')).toBe('a');
    expect(r.root('b')).toBe('b');
    expect(same(r, '', 'a')).toBe(false);
  });

  describe('cycles in data changed by hand', () => {
    it.each([
      ['two companies', [alias('a', 'b'), alias('b', 'a')], ['a', 'b']],
      ['three companies', [alias('c', 'a'), alias('a', 'b'), alias('b', 'c')], ['a', 'b', 'c']],
      [
        'a cycle with branches',
        [alias('a', 'b'), alias('b', 'a'), alias('c', 'a'), alias('d', 'b'), alias('e', 'd')],
        ['a', 'b', 'c', 'd', 'e'],
      ],
      [
        'a chain leading into a cycle',
        [alias('x', 'y'), alias('y', 'b'), alias('b', 'c'), alias('c', 'b')],
        ['x', 'y', 'b', 'c'],
      ],
    ])('%s: one root whatever the starting point', (_, aliases, keys) => {
      const r = new CompanyResolver(aliases);
      const roots = new Set(keys.map((k) => r.root(k)));
      expect(roots.size).toBe(1);
    });

    it('picks the smallest key of the cycle, not a key leading into it', () => {
      const r = new CompanyResolver([alias('a', 'y'), alias('y', 'z'), alias('z', 'y')]);
      expect(r.root('a')).toBe('y');
    });

    it('does not merge a cycle with unrelated companies', () => {
      const r = new CompanyResolver([alias('a', 'b'), alias('b', 'a'), alias('c', 'd')]);
      expect(same(r, 'a', 'c')).toBe(false);
      expect(same(r, 'b', 'd')).toBe(false);
    });
  });

  describe('link', () => {
    it('points the root of the first company at the root of the second', () => {
      const r = new CompanyResolver([alias('hays', 'ideamotive')]);
      expect(r.link('michael page', 'hays')).toEqual(alias('michael page', 'ideamotive'));
      expect(same(r, 'michael page', 'ideamotive')).toBe(true);
    });

    it('links roots, so an existing alias is never overwritten', () => {
      const r = new CompanyResolver([alias('hays', 'ideamotive'), alias('antal', 'rublon')]);
      expect(r.link('hays', 'antal')).toEqual(alias('ideamotive', 'rublon'));
      for (const key of ['hays', 'ideamotive', 'antal']) expect(r.root(key)).toBe('rublon');
    });

    it.each([
      ['the same key', [], 'a', 'a'],
      ['a direct alias', [alias('a', 'b')], 'a', 'b'],
      ['the reverse of a direct alias', [alias('a', 'b')], 'b', 'a'],
      ['a chain', [alias('a', 'b'), alias('b', 'c')], 'c', 'a'],
      ['two branches of one tree', [alias('a', 'c'), alias('b', 'c')], 'a', 'b'],
      ['members of a cycle', [alias('a', 'b'), alias('b', 'a')], 'b', 'a'],
    ])('returns null for companies already joined: %s', (_, aliases, a, b) => {
      expect(new CompanyResolver(aliases).link(a, b)).toBeNull();
    });

    it('never creates a cycle, whatever the order of links', () => {
      const r = new CompanyResolver([]);
      const links: [string, string][] = [
        ['a', 'b'],
        ['b', 'c'],
        ['c', 'a'],
        ['d', 'a'],
        ['a', 'd'],
        ['e', 'f'],
        ['f', 'b'],
      ];
      const records = links.map(([x, y]) => r.link(x, y)).filter((l) => l !== null);
      expect(records).toHaveLength(5);
      const rebuilt = new CompanyResolver(records);
      const roots = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((k) => rebuilt.root(k)));
      expect(roots.size).toBe(1);
      // Without a cycle every alias key appears once: no record replaced another.
      expect(new Set(records.map((l) => l.aliasKey)).size).toBe(records.length);
    });

    it('breaks a cycle from a backup without splitting its companies', () => {
      const r = new CompanyResolver([alias('a', 'b'), alias('b', 'a')]);
      expect(r.link('b', 'x')).toEqual(alias('a', 'x'));
      for (const key of ['a', 'b']) expect(r.root(key)).toBe('x');
    });
  });
});
