import { OWN_TEXT_PREFIX, type PortalEntry } from '../config/portals';
import { cleanText } from '../matching/normalize';
import type { OfferData } from '../matching/types';
import { elementText, ownText, queryAll } from './dom';

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject => !!value && typeof value === 'object';

function decodeEntities(text: string): string {
  if (!/&[#a-z0-9]+;/i.test(text)) return text;
  return new DOMParser().parseFromString(text, 'text/html').body.textContent ?? text;
}

function isJobPosting(node: JsonObject): boolean {
  const type = node['@type'];
  return type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'));
}

/** JSON-LD nests a posting in a list or a @graph, a level or two deep: no need to walk a page's whole data. */
const MAX_DEPTH = 5;

function jobPostings(data: unknown, depth = 0): JsonObject[] {
  if (depth > MAX_DEPTH) return [];
  if (Array.isArray(data)) return data.flatMap((item) => jobPostings(item, depth + 1));
  if (!isObject(data)) return [];
  if (isJobPosting(data)) return [data];
  return '@graph' in data ? jobPostings(data['@graph'], depth + 1) : [];
}

function organizationName(org: unknown): string {
  if (typeof org === 'string') return org;
  if (Array.isArray(org)) return organizationName(org[0]);
  return isObject(org) && typeof org.name === 'string' ? org.name : '';
}

/**
 * Returns null when the page describes several different offers. Pages that switch views without reloading
 * may still hold the JSON-LD of offers opened earlier, and nothing tells which one is on screen.
 */
function readJsonLd(doc: Document): OfferData | null {
  const offers = new Map<string, OfferData>();
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let data: unknown;
    try {
      data = JSON.parse(script.textContent ?? '');
    } catch {
      continue;
    }
    for (const posting of jobPostings(data)) {
      const title = cleanText(decodeEntities(typeof posting.title === 'string' ? posting.title : ''));
      const company = cleanText(decodeEntities(organizationName(posting.hiringOrganization)));
      if (title && company) offers.set(`${company}\u0001${title}`, { title, company });
    }
  }
  return offers.size === 1 ? [...offers.values()][0]! : null;
}

export function pageField(doc: Document, selector: string): { element: Element; text: string } | null {
  const value = selector.trim();
  const own = value.startsWith(OWN_TEXT_PREFIX);
  const css = own ? value.slice(OWN_TEXT_PREFIX.length).trim() : value;
  const element = queryAll(doc, css).find((el) => el.checkVisibility());
  return element ? { element, text: own ? ownText(element) : elementText(element) } : null;
}

/**
 * With `offer` selectors, a missing field is not taken from JSON-LD: that JSON-LD may be left over from
 * an offer opened earlier, and the result would mix two offers.
 */
export function extractPageOffer(doc: Document, entry: PortalEntry | null): OfferData | null {
  const offer = entry?.offer;
  if (!offer?.title) return readJsonLd(doc);
  const title = pageField(doc, offer.title)?.text;
  const company = pageField(doc, offer.company)?.text;
  return title && company ? { title, company } : null;
}
