import builtinPortals from './builtin-portals.json';

export interface PortalEntry {
  card: string;
  title: string;
  company: string;
  link?: string;
  applied?: string;
  offer?: { title: string; company: string };
}

type PortalConfig = Record<string, PortalEntry>;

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

export function matchPatterns(config: PortalConfig): string[] {
  return Object.keys(config).flatMap((domain) => [`*://${domain}/*`, `*://*.${domain}/*`]);
}
