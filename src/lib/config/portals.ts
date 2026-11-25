import builtinPortals from './builtin-portals.json';

export const CLOSEST_PREFIX = 'closest:';

export interface PortalEntry {
  card: string;
  title: string;
  company: string;
  link?: string;
  applied?: string;
  offer?: { title: string; company: string };
}

export type PortalConfig = Record<string, PortalEntry>;

export const BUILTIN_PORTALS: PortalConfig = builtinPortals;

export function findPortal(config: PortalConfig, hostname: string): PortalEntry | null {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  let best: { domain: string; entry: PortalEntry } | null = null;
  for (const [domain, entry] of Object.entries(config)) {
    const key = domain.toLowerCase();
    const matches = host === key || host.endsWith(`.${key}`);
    if (matches && (!best || key.length > best.domain.length)) best = { domain: key, entry };
  }
  return best?.entry ?? null;
}

/** The manifest grants access to these domains, so only other domains need a permission and a registered script. */
export const coveredByBuiltIn = (domain: string) => findPortal(BUILTIN_PORTALS, domain) !== null;

export function matchPatterns(domains: string[]): string[] {
  return domains.flatMap((domain) => [`*://${domain}/*`, `*://*.${domain}/*`]);
}
