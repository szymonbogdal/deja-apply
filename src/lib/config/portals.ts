import builtinPortals from './builtin-portals.json';

export const CLOSEST_PREFIX = 'closest:';
export const OWN_TEXT_PREFIX = 'own:';

export function closestLink(card: string): string | null {
  const value = card.trim();
  return value.startsWith(CLOSEST_PREFIX) ? value.slice(CLOSEST_PREFIX.length).trim() : null;
}

export interface ListSelectors {
  card: string;
  title: string;
  company: string;
  link?: string;
  applied?: string;
  appliedWords?: string[];
}

/** Without the title and the company, the offer is read from its JSON-LD. */
type OfferFields = { title: string; company: string } | { title?: never; company?: never };

export type OfferSelectors = OfferFields & { apply: string };

type NoList = { [K in keyof ListSelectors]?: never };

export type PortalEntry = (ListSelectors | NoList) & { offer?: OfferSelectors };

export type PortalConfig = Record<string, PortalEntry>;

export const BUILTIN_PORTALS: PortalConfig = builtinPortals;

export const listSelectors = (entry: PortalEntry | null): ListSelectors | null =>
  entry?.card === undefined ? null : entry;

const normalizeHost = (hostname: string) => hostname.toLowerCase().replace(/\.$/, '');

function portalDomain(config: PortalConfig, hostname: string): string | null {
  const host = normalizeHost(hostname);
  let best: string | null = null;
  for (const domain of Object.keys(config)) {
    const matches = host === domain || host.endsWith(`.${domain}`);
    if (matches && (best === null || domain.length > best.length)) best = domain;
  }
  return best;
}

export function findPortal(config: PortalConfig, hostname: string): PortalEntry | null {
  const domain = portalDomain(config, hostname);
  return domain === null ? null : config[domain]!;
}

export const siteDomain = (config: PortalConfig, hostname: string) =>
  portalDomain(config, hostname) ?? normalizeHost(hostname).replace(/^www\./, '');

export function matchPatterns(domains: string[]): string[] {
  return domains.flatMap((domain) => [`*://${domain}/*`, `*://*.${domain}/*`]);
}
