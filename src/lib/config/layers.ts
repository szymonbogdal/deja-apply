import { findPortal, type PortalConfig, type PortalEntry } from './portals';

type Disabled = { disabled: true };

export type LocalEntry = (PortalEntry | Disabled) & { basedOn?: string };
export type LocalPortals = Record<string, LocalEntry>;

export type PortalSource = 'built-in' | 'modified' | 'custom' | 'disabled';

export interface PortalRow {
  domain: string;
  source: PortalSource;
  entry: PortalEntry;
  outdated: boolean;
}

type PortalImportKind = 'new' | 'overrides-built-in' | 'replaces-yours';

export interface PortalImport {
  domain: string;
  entry: LocalEntry;
  kind: PortalImportKind;
}

export const isDisabled = (entry: LocalEntry): entry is Disabled & { basedOn?: string } => 'disabled' in entry;

function withoutBase(entry: LocalEntry): PortalEntry | Disabled {
  const copy = { ...entry };
  delete copy.basedOn;
  return copy;
}

function canonicalJson(value: unknown): string {
  if (!value || typeof value !== 'object') return JSON.stringify(value);
  const object = value as Record<string, unknown>;
  const fields = Object.keys(object)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`);
  return `{${fields.join(',')}}`;
}

export const sameContent = (a: LocalEntry, b: LocalEntry) =>
  canonicalJson(withoutBase(a)) === canonicalJson(withoutBase(b));

/** FNV-1a over the entry with sorted keys, so reordering fields in the JSON file does not count as a change. */
function entryHash(entry: PortalEntry): string {
  const text = canonicalJson(entry);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** The local layer replaces whole entries, the domain is looked up in the result, not in each layer. */
export function mergePortals(builtin: PortalConfig, local: LocalPortals): PortalConfig {
  const merged = { ...builtin };
  for (const [domain, entry] of Object.entries(local)) {
    const content = withoutBase(entry);
    if ('disabled' in content) delete merged[domain];
    else merged[domain] = content;
  }
  return merged;
}

export function listPortals(builtin: PortalConfig, local: LocalPortals): PortalRow[] {
  const domains = [...new Set([...Object.keys(builtin), ...Object.keys(local)])].sort();
  return domains.map((domain) => {
    const own = local[domain];
    const base = builtin[domain];
    const outdated = !!own && !!base && own.basedOn !== entryHash(base);
    if (!own) return { domain, source: 'built-in', entry: base!, outdated };
    if (isDisabled(own)) return { domain, source: 'disabled', entry: base!, outdated };
    return { domain, source: base ? 'modified' : 'custom', entry: withoutBase(own) as PortalEntry, outdated };
  });
}

export function setLocalEntry(
  builtin: PortalConfig,
  local: LocalPortals,
  domain: string,
  entry: PortalEntry | Disabled,
): LocalPortals {
  const base = builtin[domain];
  const own = local[domain];
  const basedOn = own ? own.basedOn : base && entryHash(base);
  return { ...local, [domain]: basedOn === undefined ? entry : { ...entry, basedOn } };
}

export const enablePortals = (local: LocalPortals, domains: string[]): LocalPortals =>
  Object.fromEntries(
    Object.entries(local).filter(([domain, entry]) => !(isDisabled(entry) && domains.includes(domain))),
  );

export function addPortalDomain(builtin: PortalConfig, local: LocalPortals, domain: string): LocalPortals {
  const own = local[domain];
  if (own && isDisabled(own)) return enablePortals(local, [domain]);
  return findPortal(mergePortals(builtin, local), domain) ? local : setLocalEntry(builtin, local, domain, {});
}

export function keepLocalEntry(builtin: PortalConfig, local: LocalPortals, domain: string): LocalPortals {
  const own = local[domain];
  const base = builtin[domain];
  if (!own || !base) return local;
  return { ...local, [domain]: { ...own, basedOn: entryHash(base) } };
}

export function planPortalImport(builtin: PortalConfig, local: LocalPortals, incoming: LocalPortals): PortalImport[] {
  const plan: PortalImport[] = [];
  for (const [domain, entry] of Object.entries(incoming)) {
    const own = local[domain];
    if (own) {
      if (!sameContent(entry, own)) plan.push({ domain, entry, kind: 'replaces-yours' });
      continue;
    }
    const base = isDisabled(entry) ? builtin[domain] : findPortal(builtin, domain);
    if (base && sameContent(entry, base)) continue;
    plan.push({ domain, entry, kind: base ? 'overrides-built-in' : 'new' });
  }
  return plan;
}
