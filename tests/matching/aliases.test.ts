import { describe, expect, it } from 'vitest';
import { CompanyResolver } from '@/lib/matching/aliases';

const alias = (aliasKey: string, canonicalKey: string) => ({ aliasKey, canonicalKey });

describe('CompanyResolver', () => {
  it('treats a company without aliases as its own root', () => {
    const r = new CompanyResolver([]);
    expect(r.root('acme')).toBe('acme');
    expect(r.same('acme', 'acme')).toBe(true);
    expect(r.same('acme', 'globex')).toBe(false);
  });

  it('joins companies through a chain of aliases in any direction', () => {
    const r = new CompanyResolver([alias('a', 'b'), alias('c', 'b'), alias('b', 'd'), alias('e', 'c')]);
    for (const key of ['a', 'b', 'c', 'd', 'e']) expect(r.root(key)).toBe('d');
    expect(r.same('a', 'e')).toBe(true);
  });

  it('keeps separate groups apart', () => {
    const r = new CompanyResolver([alias('hays', 'ideamotive'), alias('antal', 'rublon')]);
    expect(r.same('hays', 'ideamotive')).toBe(true);
    expect(r.same('antal', 'rublon')).toBe(true);
    expect(r.same('hays', 'antal')).toBe(false);
    expect(r.same('ideamotive', 'rublon')).toBe(false);
  });

  it('ignores self-references and empty keys', () => {
    const r = new CompanyResolver([alias('a', 'a'), alias('', 'a'), alias('b', '')]);
    expect(r.root('a')).toBe('a');
    expect(r.root('b')).toBe('b');
    expect(r.same('', 'a')).toBe(false);
  });

  describe('cycles from an edited backup', () => {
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
      expect(r.same('a', 'c')).toBe(false);
      expect(r.same('b', 'd')).toBe(false);
    });
  });
});
