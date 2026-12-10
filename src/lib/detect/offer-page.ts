import { CLOSEST_PREFIX, listSelectors, type ListSelectors, type PortalEntry } from '../config/portals';
import { findCards, readCard } from '../extract/cards';
import { elementText, queryAll } from '../extract/dom';
import { textTokens } from './vocabulary';

const COMBINATORS = new Set([' ', '>', '+', '~']);

/** Splits on top-level commas and keeps what follows the last combinator: the part that matches the link itself. */
function linkCompounds(selector: string): string[] {
  const compounds: string[] = [];
  let quote = '';
  let depth = 0;
  let start = 0;
  let last = '';
  for (let i = 0; i <= selector.length; i++) {
    const char = selector[i] ?? ',';
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === "'" || char === '"') quote = char;
    else if (char === '[' || char === '(') depth++;
    else if (char === ']' || char === ')') depth--;
    else if (depth === 0 && (COMBINATORS.has(char) || char === ',')) {
      last = selector.slice(start, i).trim() || last;
      start = i + 1;
      if (char !== ',') continue;
      compounds.push(last);
      last = '';
    }
  }
  return compounds.filter(Boolean);
}

/** "a[href]" or "a:not([href*='apply'])" match any URL: only a test of what the href holds tells offer links apart. */
const testsHref = (compound: string) => /\[href\s*[~|^$*]?=/.test(compound.replace(/:not\([^)]*\)/g, ''));

function matchesLinkSelector(doc: Document, list: ListSelectors, url: URL): boolean {
  const card = list.card.startsWith(CLOSEST_PREFIX) ? list.card.slice(CLOSEST_PREFIX.length) : '';
  const compounds = [list.link ?? '', card].flatMap(linkCompounds).filter(testsHref);
  const link = doc.createElement('a');
  return [url.href, url.pathname + url.search].some((href) => {
    link.setAttribute('href', href);
    return compounds.some((compound) => {
      try {
        return link.matches(compound);
      } catch {
        return false;
      }
    });
  });
}

const pathTokens = (url: URL) => url.pathname.split(/[/,;]/).filter(Boolean);

/**
 * Link selectors often do not use the href, so the shape comes from the card links on the page: offers linked as
 * "/jobs/<slug>,offer,<id>" make "/jobs/backend-dev,offer,123" an offer URL, but not "/jobs/php;kw".
 */
function matchesCardLinks(doc: Document, list: ListSelectors, url: URL): boolean {
  const links = findCards(doc, list, url.href).flatMap((card) => readCard(card, list, url.href).url ?? []);
  const page = pathTokens(url);
  const alike = links
    .map((link) => new URL(link))
    .filter((link) => link.host === url.host)
    .map(pathTokens)
    .filter((tokens) => tokens.length === page.length);
  if (alike.length < 2 || alike.length * 2 < links.length) return false;
  const fixed = page.map((_, i) => alike.every((tokens) => tokens[i] === alike[0]![i]));
  return fixed.some(Boolean) && page.every((token, i) => !fixed[i] || token === alike[0]![i]);
}

function matchesOfferLink(doc: Document, entry: PortalEntry, url: URL): boolean {
  const list = listSelectors(entry);
  return !list || matchesLinkSelector(doc, list, url) || matchesCardLinks(doc, list, url);
}

function spellsHeading(doc: Document, url: URL): boolean {
  const heading = new Set(textTokens(elementText(queryAll(doc, 'h1').find((el) => el.checkVisibility()))));
  let path: string[];
  try {
    path = textTokens(decodeURIComponent(url.pathname));
  } catch {
    return false;
  }
  return new Set(path.filter((word) => heading.has(word))).size >= 2;
}

/**
 * Whether the page shows a single offer, judged by its URL: it has the shape of the offer links on the site's lists
 * and spells the page heading, as offer URLs do ("/job/php-developer-acme"). Filtered lists can share the shape.
 */
export function looksLikeOfferPage(doc: Document, entry: PortalEntry, url: string): boolean {
  const parsed = new URL(url);
  return spellsHeading(doc, parsed) && matchesOfferLink(doc, entry, parsed);
}
