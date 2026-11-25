import type { CompanyAlias } from './types';

/**
 * Company aliases as union-find trees: an alias record is a pointer to the parent. Companies connected
 * by any chain of aliases are one company, whatever the direction of the records.
 */
export class CompanyResolver {
  private parent = new Map<string, string>();

  constructor(aliases: CompanyAlias[]) {
    for (const a of aliases) {
      if (a.aliasKey && a.canonicalKey && a.aliasKey !== a.canonicalKey) this.parent.set(a.aliasKey, a.canonicalKey);
    }
  }

  /**
   * Aliases are never written in a way that creates a cycle, but an edited backup file can contain one.
   * The root of a cycle is its smallest key, so it does not depend on where the walk started.
   */
  root(key: string): string {
    const path: string[] = [];
    const index = new Map<string, number>();
    let current = key;
    let next = this.parent.get(current);
    while (next !== undefined) {
      const seenAt = index.get(current);
      if (seenAt !== undefined) {
        return path.slice(seenAt).reduce((min, k) => (k < min ? k : min));
      }
      index.set(current, path.length);
      path.push(current);
      current = next;
      next = this.parent.get(current);
    }
    return current;
  }

  same(a: string, b: string): boolean {
    return this.root(a) === this.root(b);
  }

  /**
   * Joins two companies by pointing the root of `a` at the root of `b`. A root has no record of its own,
   * so no existing link is overwritten. Exception is the root of a cycle, where overwriting breaks
   * the cycle and every company in it still leads to the same root. Returns the record to store, or
   * null when the companies are already one.
   */
  link(a: string, b: string): CompanyAlias | null {
    const rootA = this.root(a);
    const rootB = this.root(b);
    if (rootA === rootB) return null;
    this.parent.set(rootA, rootB);
    return { aliasKey: rootA, canonicalKey: rootB };
  }
}
