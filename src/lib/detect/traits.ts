import { cleanText } from '../extract/dom';
import { fold, hasGenderMarker, hasLegalForm, normalizeCompany } from '../matching/normalize';
import { cleanUrl } from '../matching/url';
import { hasJobWord, looksLikePlace, looksNumeric, textTokens } from './vocabulary';

export interface CardContext {
  card: Element;
  url: string | undefined;
}

export const TRAITS = [
  'jobWord',
  'gender',
  'heading',
  'titleHint',
  'companyHint',
  'companyLink',
  'offerLink',
  'linkLabel',
  'logo',
  'besideImage',
  'legal',
  'known',
  'slug',
  'place',
  'numeric',
  'long',
] as const;

export type Traits = Record<(typeof TRAITS)[number], number>;

// A hint starts a word, so that "opacity-80" holds no "city" and "card-subtitle" no "title".
const TITLE_HINT =
  /(?<![a-z])(title|position(?!-(relative|absolute|static|fixed|sticky))|stanowisk|(job|offer)[-_ ]?name|heading)/;
const COMPANY_HINT = /(?<![a-z])(company|employer|firm|organi[sz]ation|pracodaw|brand|recruiter)/;
const PLACE_HINT = /(?<![a-z])(locat|city|address|region|workplace|work[-_ ]?mode|lokaliz|miejsc|miasto)/;
const COMPANY_PATH = /compan|employer|firm|pracodaw|brand|profil|recruiter|organi[sz]ation/i;
const HINT_ATTR = /^(class|id|itemprop|aria-label|data-[\w-]+)$/;

export interface ListPage {
  base: string;
  known: Set<string>;
}

interface CardInfo {
  card: Element;
  url: string | undefined;
  base: string;
  slug: Set<string>;
  labels: string[];
  logos: string[];
}

function slugWords(url: string | undefined): Set<string> {
  if (!url) return new Set();
  const { pathname } = new URL(url);
  try {
    return new Set(textTokens(decodeURIComponent(pathname)));
  } catch {
    return new Set(textTokens(pathname));
  }
}

function describeCard({ card, url }: CardContext, base: string): CardInfo {
  const attr = (el: Element, name: string) => fold(el.getAttribute(name) ?? '');
  const labels = [...card.querySelectorAll('[href][title], [href][aria-label]')].flatMap((el) => [
    attr(el, 'title'),
    attr(el, 'aria-label'),
  ]);
  const logos = [...card.querySelectorAll('img[alt]')].map((img) => attr(img, 'alt'));
  return { card, url, base, slug: slugWords(url), labels: labels.filter(Boolean), logos: logos.filter(Boolean) };
}

const hintWords = (text: string) => text.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase();

const hintText = (nodes: Element[]) =>
  hintWords(
    nodes
      .flatMap((node) => [...node.attributes].filter((attr) => HINT_ATTR.test(attr.name)))
      .map((attr) => `${attr.name}=${attr.value}`)
      .join(' '),
  );

/** The text just before the element when it reads like a label: "Employer:", "Pracodawca:". */
function labelOf(el: Element): string {
  let node = el.previousSibling;
  while (node && node.nodeType === Node.TEXT_NODE && !node.textContent!.trim()) node = node.previousSibling;
  const text = cleanText(node?.textContent);
  return text.length <= 40 && text.endsWith(':') ? text : '';
}

const hasHint = (text: string) => [TITLE_HINT, COMPANY_HINT, PLACE_HINT].some((hint) => hint.test(text));

/**
 * The nearest labelled element tells the role: "company-name" inside "company_location" is a company, so outer
 * labels are read only when the element and what it wraps have none.
 */
function hintsOf(el: Element, card: Element): string {
  const own = `${hintText([el, ...el.querySelectorAll('*')])} ${hintWords(labelOf(el))}`;
  if (hasHint(own)) return own;
  for (let node = el.parentElement; node && node !== card; node = node.parentElement) {
    const text = hintText([node]);
    if (hasHint(text)) return text;
  }
  return '';
}

function linksAround(el: Element, card: Element): Element[] {
  const around = el.closest('[href]');
  return [...el.querySelectorAll('[href]'), ...(around && card.contains(around) ? [around] : [])];
}

function resolve(link: Element, base: string): URL | null {
  try {
    return new URL(link.getAttribute('href')!, base);
  } catch {
    return null;
  }
}

const isOfferLink = (link: Element, info: CardInfo) =>
  !!info.url && cleanUrl(link.getAttribute('href')!, info.base) === info.url;

const linksCompany = (links: Element[], info: CardInfo) =>
  links.some((link) => !isOfferLink(link, info) && COMPANY_PATH.test(resolve(link, info.base)?.pathname ?? ''));

/** The text of a link to the offer is its title, unless the whole card is that link. */
const namesOffer = (el: Element, links: Element[], info: CardInfo) =>
  links.some((link) => isOfferLink(link, info) && cleanText(link.textContent) === cleanText(el.textContent));

/** A wrapper that holds only this text and an image, like a logo with the company name under it. */
function besideImage(el: Element, card: Element): boolean {
  const text = el.textContent!.trim();
  for (let box = el.parentElement; box && card.contains(box); box = box.parentElement) {
    if (box.textContent!.trim() !== text) return false;
    if ([...box.querySelectorAll('img')].some((img) => !el.contains(img))) return true;
    if (box === card) return false;
  }
  return false;
}

function slugShare(text: string, slug: Set<string>): number {
  const words = textTokens(text);
  return words.length ? words.filter((word) => slug.has(word)).length / words.length : 0;
}

function traitsOf(el: Element, info: CardInfo, known: Set<string>): Traits {
  const text = cleanText(el.textContent);
  const folded = fold(text);
  const hints = hintsOf(el, info.card);
  const heading = el.closest('h1, h2, h3, h4, h5, h6') ?? el.querySelector('h1, h2, h3, h4, h5, h6');
  const links = linksAround(el, info.card);
  return {
    jobWord: +hasJobWord(text),
    gender: +hasGenderMarker(text),
    heading: +(!!heading && info.card.contains(heading)),
    titleHint: +TITLE_HINT.test(hints),
    companyHint: +COMPANY_HINT.test(hints),
    companyLink: +linksCompany(links, info),
    offerLink: +namesOffer(el, links, info),
    linkLabel: +(folded.length > 1 && info.labels.some((label) => label.includes(folded))),
    logo: +(folded.length > 1 && info.logos.some((alt) => alt.includes(folded))),
    besideImage: +besideImage(el, info.card),
    legal: +hasLegalForm(text),
    known: +known.has(normalizeCompany(text)),
    slug: slugShare(text, info.slug),
    place: +(looksLikePlace(text) || PLACE_HINT.test(hints)),
    numeric: +looksNumeric(text),
    long: +(text.length > 120),
  };
}

/** Traits of the cards' elements, each computed once: slots and gap filling ask for the same elements. */
export function traitReader(contexts: CardContext[], { base, known }: ListPage): (el: Element, card: number) => Traits {
  const infos = contexts.map((context) => describeCard(context, base));
  const cache = new Map<Element, Traits>();
  return (el, card) => {
    let traits = cache.get(el);
    if (!traits) cache.set(el, (traits = traitsOf(el, infos[card]!, known)));
    return traits;
  };
}
