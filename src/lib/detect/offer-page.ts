import { CLOSEST_PREFIX, listSelectors, type PortalEntry } from '../config/portals';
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

function matchesOfferLink(doc: Document, entry: PortalEntry, url: URL): boolean {
  const list = listSelectors(entry);
  if (!list) return true;
  const card = list.card.startsWith(CLOSEST_PREFIX) ? list.card.slice(CLOSEST_PREFIX.length) : '';
  const compounds = [list.link ?? '', card].flatMap(linkCompounds).filter((part) => part.includes('[href'));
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
  return matchesOfferLink(doc, entry, parsed) && spellsHeading(doc, parsed);
}
