import { closestLink, listSelectors, type ListSelectors, type PortalEntry } from '../config/portals';
import { findCards, readCard } from '../extract/cards';
import { elementText, queryAll } from '../extract/dom';
import { lastCompound, selectorList } from '../selectors/list';
import { SPELLED_WORDS } from './list';
import { pathWords, textTokens } from './vocabulary';

/** "a[href]" or "a:not([href*='apply'])" match any URL: only a test of what the href holds tells offer links apart. */
const testsHref = (compound: string) => /\[href\s*[~|^$*]?=/.test(compound.replace(/:not\([^)]*\)/g, ''));

function matchesLinkSelector(doc: Document, list: ListSelectors, url: URL): boolean {
  const compounds = [list.link ?? '', closestLink(list.card) ?? '']
    .flatMap(selectorList)
    .map(lastCompound)
    .filter(testsHref);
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
  // A shape shared by fewer than half of the card links is no pattern of offer links.
  if (alike.length < 2 || alike.length * 2 < links.length) return false;
  const fixed = page.map((_, i) => alike.every((tokens) => tokens[i] === alike[0]![i]));
  return fixed.some(Boolean) && page.every((token, i) => !fixed[i] || token === alike[0]![i]);
}

function matchesOfferLink(doc: Document, entry: PortalEntry, url: URL): boolean {
  const list = listSelectors(entry);
  return !list || matchesLinkSelector(doc, list, url) || matchesCardLinks(doc, list, url);
}

export const pageHeading = (doc: Document) =>
  queryAll(doc.body, 'h1').find((el) => elementText(el) && el.checkVisibility()) ?? null;

function spellsHeading(doc: Document, url: URL): boolean {
  const heading = new Set(textTokens(elementText(pageHeading(doc))));
  return new Set(pathWords(url).filter((word) => heading.has(word))).size >= SPELLED_WORDS;
}

/**
 * Whether the page shows a single offer, judged by its URL: it has the shape of the offer links on the site's lists
 * and spells the page heading, as offer URLs do ("/job/php-developer-acme"). Filtered lists can share the shape.
 */
export function looksLikeOfferPage(doc: Document, entry: PortalEntry, url: string): boolean {
  const parsed = new URL(url);
  return spellsHeading(doc, parsed) && matchesOfferLink(doc, entry, parsed);
}
