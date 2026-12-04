import builtinPortals from './builtin-portals.json';

export const CLOSEST_PREFIX = 'closest:';
export const OWN_TEXT_PREFIX = 'own:';

export interface ListSelectors {
  card: string;
  title: string;
  company: string;
  link?: string;
  applied?: string;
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

function portalDomain(config: PortalConfig, hostname: string): string | null {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  let best: string | null = null;
  for (const domain of Object.keys(config)) {
    const key = domain.toLowerCase();
    const matches = host === key || host.endsWith(`.${key}`);
    if (matches && (best === null || key.length > best.length)) best = domain;
  }
  return best;
}

export function findPortal(config: PortalConfig, hostname: string): PortalEntry | null {
  const domain = portalDomain(config, hostname);
  return domain === null ? null : config[domain]!;
}

export const siteDomain = (config: PortalConfig, hostname: string) =>
  portalDomain(config, hostname) ??
  hostname
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^www\./, '');

/** The manifest grants access to these domains, so only other domains need a permission and a registered script. */
export const coveredByBuiltIn = (domain: string) => findPortal(BUILTIN_PORTALS, domain) !== null;

export function matchPatterns(domains: string[]): string[] {
  return domains.flatMap((domain) => [`*://${domain}/*`, `*://*.${domain}/*`]);
}
