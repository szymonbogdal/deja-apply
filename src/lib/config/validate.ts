import type { LocalEntry, LocalPortals } from './layers';
import { BUILTIN_PORTALS, CLOSEST_PREFIX, OWN_TEXT_PREFIX } from './portals';

const REQUIRED_FIELDS = ['card', 'title', 'company'] as const;
const LIST_FIELDS = [...REQUIRED_FIELDS, 'link', 'applied'] as const;
const OFFER_FIELDS = ['title', 'company', 'apply'] as const;
const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/;

type SelectorCheck = (selector: string) => boolean;

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

export const isPortalDomain = (domain: string) => DOMAIN_RE.test(domain);

let probe: DocumentFragment | undefined;

function isValidSelector(selector: string): boolean {
  try {
    (probe ??= document.createDocumentFragment()).querySelector(selector);
    return true;
  } catch {
    return false;
  }
}

type ConfigProblem =
  | 'not-object'
  | 'unknown-field'
  | 'required'
  | 'not-string'
  | 'closest-place'
  | 'own-place'
  | 'no-selector'
  | 'invalid-selector'
  | 'applied-words'
  | 'applied-words-alone'
  | 'offer-not-object'
  | 'based-on'
  | 'disabled'
  | 'disabled-custom'
  | 'domain-key'
  | 'sites-not-object';

export interface ConfigError {
  problem: ConfigProblem;
  domain?: string;
  field?: string;
  value?: string;
}

const PREFIX_PROBLEMS = { [CLOSEST_PREFIX]: 'closest-place', [OWN_TEXT_PREFIX]: 'own-place' } as const;

function selectorError(
  field: string,
  value: unknown,
  allowed: string | null,
  check: SelectorCheck,
): ConfigError | null {
  if (typeof value !== 'string' || !value.trim()) return { problem: 'not-string', field };
  let selector = value.trim();
  for (const [prefix, problem] of Object.entries(PREFIX_PROBLEMS)) {
    if (!selector.startsWith(prefix)) continue;
    if (prefix !== allowed) return { problem, field };
    selector = selector.slice(prefix.length).trim();
    if (!selector) return { problem: 'no-selector', field, value: prefix };
  }
  return check(selector) ? null : { problem: 'invalid-selector', field, value: selector };
}

function appliedWordsError(raw: Record<string, unknown>): ConfigError | null {
  const words = raw.appliedWords;
  if (!Array.isArray(words) || words.length === 0 || words.some((word) => typeof word !== 'string' || !word.trim())) {
    return { problem: 'applied-words' };
  }
  return 'applied' in raw ? null : { problem: 'applied-words-alone' };
}

function unknownFields(entry: Record<string, unknown>, allowed: readonly string[], parent = ''): ConfigError[] {
  return Object.keys(entry)
    .filter((key) => !allowed.includes(key))
    .map((key) => ({ problem: 'unknown-field', field: parent + key, value: allowed.join(', ') }));
}

function offerErrors(offer: unknown, check: SelectorCheck): ConfigError[] {
  if (!isObject(offer)) return [{ problem: 'offer-not-object' }];
  const errors = unknownFields(offer, OFFER_FIELDS, 'offer.');
  const readsOffer = 'title' in offer || 'company' in offer;
  for (const name of OFFER_FIELDS) {
    const field = `offer.${name}`;
    let error: ConfigError | null = null;
    if (name in offer) error = selectorError(field, offer[name], name === 'apply' ? null : OWN_TEXT_PREFIX, check);
    else if (name === 'apply' || readsOffer) error = { problem: 'required', field };
    if (error) errors.push(error);
  }
  return errors;
}

export function validatePortalEntry(raw: unknown, check: SelectorCheck = isValidSelector): ConfigError[] {
  if (!isObject(raw)) return [{ problem: 'not-object' }];
  const errors = unknownFields(raw, [...LIST_FIELDS, 'appliedWords', 'offer']);
  if (LIST_FIELDS.some((field) => field in raw)) {
    for (const field of REQUIRED_FIELDS) if (!(field in raw)) errors.push({ problem: 'required', field });
  }
  for (const field of LIST_FIELDS) {
    if (!(field in raw)) continue;
    const error = selectorError(field, raw[field], field === 'card' ? CLOSEST_PREFIX : null, check);
    if (error) errors.push(error);
  }
  const wordsError = 'appliedWords' in raw && appliedWordsError(raw);
  if (wordsError) errors.push(wordsError);
  if ('offer' in raw) errors.push(...offerErrors(raw.offer, check));
  return errors;
}

function parseLocalEntry(domain: string, raw: unknown, check: SelectorCheck): LocalEntry | ConfigError[] {
  if (!isObject(raw)) return [{ problem: 'not-object' }];
  const { basedOn, ...entry } = raw;
  if (basedOn !== undefined && typeof basedOn !== 'string') return [{ problem: 'based-on' }];
  const base = basedOn === undefined ? {} : { basedOn };
  if ('disabled' in entry) {
    if (entry.disabled !== true || Object.keys(entry).length > 1) return [{ problem: 'disabled' }];
    if (!(domain in BUILTIN_PORTALS)) return [{ problem: 'disabled-custom' }];
    return { disabled: true, ...base };
  }
  const errors = validatePortalEntry(entry, check);
  return errors.length > 0 ? errors : { ...(entry as unknown as LocalEntry), ...base };
}

export function parseLocalPortals(
  raw: unknown,
  check: SelectorCheck = isValidSelector,
): { portals: LocalPortals; errors: ConfigError[] } {
  if (!isObject(raw)) return { portals: {}, errors: [{ problem: 'sites-not-object' }] };
  const portals: LocalPortals = {};
  const errors: ConfigError[] = [];
  for (const [key, value] of Object.entries(raw)) {
    const domain = key.trim().toLowerCase();
    if (!isPortalDomain(domain)) {
      errors.push({ problem: 'domain-key', domain: key });
      continue;
    }
    const entry = parseLocalEntry(domain, value, check);
    if (Array.isArray(entry)) errors.push(...entry.map((error) => ({ ...error, domain })));
    else portals[domain] = entry;
  }
  return { portals, errors };
}
