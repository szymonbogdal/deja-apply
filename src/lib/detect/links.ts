import { queryAll } from '../extract/dom';
import { cleanUrl, urlKey } from '../matching/url';

export interface LinkGroup {
  links: Element[];
  offers: Set<string>;
}

interface ParsedLink {
  link: Element;
  key: string;
  host: string;
  path: string;
  segments: string[];
  query: string;
}

function parseLink(link: Element, base: string, page: string | null): ParsedLink | null {
  const href = link.getAttribute('href') ?? '';
  const cleaned = cleanUrl(href, base);
  const key = cleaned && urlKey(cleaned);
  if (!cleaned || !key || key === page) return null;
  const url = new URL(cleaned);
  return {
    link,
    key,
    host: url.host.replace(/^www\./, ''),
    path: url.pathname,
    segments: url.pathname.split('/').filter(Boolean),
    query: [...new Set(url.searchParams.keys())].join('&'),
  };
}

export const inDocumentOrder = (elements: Element[]) =>
  [...elements].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

/** Shorter numbers are counts and page numbers that belong to the slug: "top-10", "page-2". */
const isId = (token: string | undefined) => !!token && /^\d{4,}$/.test(token);

/** "php-developer-123456" to "*-#": a slug with an id apart from a plain slug like "remote-jobs". */
function partShape(part: string): string {
  if (/^-?\d+$/.test(part)) return '#';
  const words = part.split('-');
  return `${isId(words[0]) ? '#-' : ''}*${words.length > 1 && isId(words.at(-1)) ? '-#' : ''}`;
}

const segmentShape = (segment: string) => segment.replace(/[^.,_;~=]+/g, partShape);

const add = (map: Map<string, Set<string>>, key: string, value: string) =>
  map.set(key, (map.get(key) ?? new Set()).add(value));

/**
 * A segment that several paths share ("/job-offer/…") is a literal part of the pattern. Not where most paths differ:
 * a slug that two offers happen to share ("senior-developer") would split them from the rest.
 */
function literalSegments(parsed: ParsedLink[]): (link: ParsedLink, i: number) => boolean {
  const paths = new Map<string, Set<string>>();
  const values = new Map<string, Set<string>>();
  const position = (link: ParsedLink, i: number) => `${link.host}/${link.segments.length}/${i}`;
  for (const link of parsed) {
    link.segments.forEach((segment, i) => {
      add(paths, position(link, i), link.path);
      add(paths, `${position(link, i)}/${segment}`, link.path);
      add(values, position(link, i), segment);
    });
  }
  return (link, i) => {
    const at = position(link, i);
    const variety = values.get(at)!.size;
    if (variety >= 3 && variety * 2 >= paths.get(at)!.size) return false;
    return paths.get(`${at}/${link.segments[i]}`)!.size > 1;
  };
}

/** Groups the page's links by URL pattern: host, literal path segments, the shape of the others, query keys. */
export function groupLinks(root: ParentNode, base: string): LinkGroup[] {
  const page = urlKey(base);
  const parsed = queryAll(root, 'a[href]')
    .map((link) => parseLink(link, base, page))
    .filter((link) => link !== null);
  const isLiteral = literalSegments(parsed);
  const groups = new Map<string, LinkGroup>();
  for (const link of parsed) {
    const path = link.segments.map((segment, i) => (isLiteral(link, i) ? segment : segmentShape(segment))).join('/');
    const pattern = `${link.host}/${path}${link.query ? `?${link.query}` : ''}`;
    const group = groups.get(pattern) ?? { links: [], offers: new Set() };
    group.links.push(link.link);
    group.offers.add(link.key);
    groups.set(pattern, group);
  }
  return [...groups.values()];
}
