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

const PREFIX_PLACES = { [CLOSEST_PREFIX]: '"card"', [OWN_TEXT_PREFIX]: '"offer.title" and "offer.company"' };

function selectorError(value: unknown, allowed: string | null, check: SelectorCheck): string | null {
  if (typeof value !== 'string' || !value.trim()) return 'must be a non-empty string';
  let selector = value.trim();
  for (const [prefix, places] of Object.entries(PREFIX_PLACES)) {
    if (!selector.startsWith(prefix)) continue;
    if (prefix !== allowed) return `"${prefix}" is allowed only in ${places}`;
    selector = selector.slice(prefix.length).trim();
    if (!selector) return `a selector is missing after "${prefix}"`;
  }
  return check(selector) ? null : `invalid CSS selector "${selector}"`;
}

function appliedWordsError(raw: Record<string, unknown>): string | null {
  const words = raw.appliedWords;
  if (!Array.isArray(words) || words.length === 0 || words.some((word) => typeof word !== 'string' || !word.trim())) {
    return '"appliedWords": must be a non-empty list of words, e.g. ["Applied"]';
  }
  return 'applied' in raw ? null : '"appliedWords": needs "applied", the selector of the elements they tell apart';
}

function unknownFields(entry: Record<string, unknown>, allowed: readonly string[]): string[] {
  return Object.keys(entry)
    .filter((key) => !allowed.includes(key))
    .map((key) => `unknown field "${key}" (allowed: ${allowed.join(', ')})`);
}

function offerErrors(offer: unknown, check: SelectorCheck): string[] {
  if (!isObject(offer)) return ['"offer" must be an object: { "title": …, "company": …, "apply": … }'];
  const errors = unknownFields(offer, OFFER_FIELDS).map((e) => `"offer": ${e}`);
  const readsOffer = 'title' in offer || 'company' in offer;
  for (const field of OFFER_FIELDS) {
    let error: string | null = null;
    if (field in offer) error = selectorError(offer[field], field === 'apply' ? null : OWN_TEXT_PREFIX, check);
    else if (field === 'apply' || readsOffer) error = 'is required';
    if (error) errors.push(`"offer.${field}": ${error}`);
  }
  return errors;
}

export function validatePortalEntry(raw: unknown, check: SelectorCheck = isValidSelector): string[] {
  if (!isObject(raw)) return ['the config must be an object with selectors'];
  const errors = unknownFields(raw, [...LIST_FIELDS, 'appliedWords', 'offer']);
  if (LIST_FIELDS.some((field) => field in raw)) {
    for (const field of REQUIRED_FIELDS) if (!(field in raw)) errors.push(`"${field}" is required`);
  }
  for (const field of LIST_FIELDS) {
    if (!(field in raw)) continue;
    const error = selectorError(raw[field], field === 'card' ? CLOSEST_PREFIX : null, check);
    if (error) errors.push(`"${field}": ${error}`);
  }
  const wordsError = 'appliedWords' in raw && appliedWordsError(raw);
  if (wordsError) errors.push(wordsError);
  if ('offer' in raw) errors.push(...offerErrors(raw.offer, check));
  return errors;
}

function parseLocalEntry(domain: string, raw: unknown, check: SelectorCheck): LocalEntry | string[] {
  if (!isObject(raw)) return ['the config must be an object with selectors'];
  const { basedOn, ...entry } = raw;
  if (basedOn !== undefined && typeof basedOn !== 'string') return ['"basedOn" must be a string'];
  const base = basedOn === undefined ? {} : { basedOn };
  if ('disabled' in entry) {
    if (entry.disabled !== true || Object.keys(entry).length > 1) return ['"disabled" must be true and come alone'];
    if (!(domain in BUILTIN_PORTALS)) return ['only a built-in site can be disabled'];
    return { disabled: true, ...base };
  }
  const errors = validatePortalEntry(entry, check);
  return errors.length > 0 ? errors : { ...(entry as unknown as LocalEntry), ...base };
}

export function parseLocalPortals(
  raw: unknown,
  check: SelectorCheck = isValidSelector,
): { portals: LocalPortals; errors: string[] } {
  if (!isObject(raw)) return { portals: {}, errors: ['must be an object: { "domain": { … } }.'] };
  const portals: LocalPortals = {};
  const errors: string[] = [];
  for (const [key, value] of Object.entries(raw)) {
    const domain = key.trim().toLowerCase();
    if (!isPortalDomain(domain)) {
      errors.push(`"${key}": the key must be a bare domain, e.g. "justjoin.it", without https:// or a path.`);
      continue;
    }
    const entry = parseLocalEntry(domain, value, check);
    if (Array.isArray(entry)) errors.push(...entry.map((e) => `"${domain}": ${e}.`));
    else portals[domain] = entry;
  }
  return { portals, errors };
}
