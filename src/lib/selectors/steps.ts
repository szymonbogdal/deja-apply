import { cleanText } from '../matching/normalize';
import { isHashed } from './generated';

/** How long a selector part is expected to survive a redesign of the site: lower is more stable. */
const Tier = {
  testAttribute: 0,
  href: 1,
  itemprop: 2,
  aria: 3,
  attributePrefix: 4,
  idOrClass: 5,
  tag: 6,
  position: 7,
} as const;

export interface Candidate {
  selector: string;
  tiers: number[];
  suffixes: string[];
}

type IsGenerated = (name: string) => boolean;

const TEST_ATTRIBUTE = /^data-(test|qa|cy|e2e|automation)/;
const IDENTIFIER = /^-?[_a-zA-Z][\w-]*$/;
/** Ids, counters and dates in a value tie it to one offer. */
const VARYING_VALUE = /\d{3}|^\d+$/;
const MAX_VALUE = 60;

const step = (selector: string, tier: number): Candidate => ({ selector, tiers: [tier], suffixes: [] });

function attributeStep(el: Element, name: string, tier: number): Candidate | null {
  const value = el.getAttribute(name)!.trim();
  if (!value) return step(`[${name}]`, tier);
  if (value.length > MAX_VALUE || VARYING_VALUE.test(value) || /['\\\n]/.test(value)) return null;
  return step(`[${name}='${value}']`, tier);
}

/** A label that repeats the element's text ("Seller profile of Patryk") belongs to one offer, not to the field. */
function ariaStep(el: Element): Candidate | null {
  const text = cleanText(el.textContent).toLowerCase();
  const label = el.getAttribute('aria-label')!.toLowerCase();
  return text && label.includes(text) ? null : attributeStep(el, 'aria-label', Tier.aria);
}

function attributeSteps(el: Element): Candidate[] {
  const steps = [...el.attributes].map((attr) => {
    if (TEST_ATTRIBUTE.test(attr.name)) return attributeStep(el, attr.name, Tier.testAttribute);
    if (attr.name === 'itemprop') return attributeStep(el, attr.name, Tier.itemprop);
    if (attr.name === 'aria-label') return ariaStep(el);
    return null;
  });
  return steps.filter((candidate) => candidate !== null);
}

/** "job-card-4459693347" to "[componentkey^='job-card-']": what an id-bearing value says before the id. */
export function prefixSteps(el: Element): Candidate[] {
  return [...el.attributes].flatMap((attr) => {
    const prefix = /^([a-z][\w-]*[-_:])\d+$/i.exec(attr.value.trim())?.[1];
    if (!prefix || !IDENTIFIER.test(attr.name) || prefix.length > MAX_VALUE || VARYING_VALUE.test(prefix)) return [];
    return [step(`[${attr.name}^='${prefix}']`, Tier.attributePrefix)];
  });
}

/**
 * The delimited parts of a link's path, one or two segments long: "/job-offer/", ",oferta,". Not the query: it holds
 * the search and tracking, which change from page to page.
 */
function hrefSteps(el: Element): Candidate[] {
  const path = el.localName === 'a' ? (el.getAttribute('href') ?? '').split(/[?#]/)[0]! : '';
  const cuts = [...path.matchAll(/[/,;]/g)].map((match) => match.index);
  const parts = new Set<string>();
  for (let i = 0; i < cuts.length; i++) {
    for (let j = i + 1; j <= i + 2 && j < cuts.length; j++) {
      const part = path.slice(cuts[i], cuts[j]! + 1);
      const words = part.split(/[/,;]/).filter(Boolean);
      if (!/[a-z]{2}/i.test(part) || /\d{3}|[.'\\]/.test(part) || words.some(isHashed)) continue;
      parts.add(part);
    }
  }
  return [...parts].map((part) => step(`a[href*='${part}']`, Tier.href));
}

function nameSteps(el: Element, isGenerated: IsGenerated): Candidate[] {
  const usable = (name: string) => IDENTIFIER.test(name) && !isGenerated(name) && !VARYING_VALUE.test(name);
  const id = el.getAttribute('id') ?? '';
  const ids = usable(id) ? [`#${id}`] : [];
  const classes = [...el.classList].filter(usable).map((name) => `.${name}`);
  return [...ids, ...classes].map((selector) => step(selector, Tier.idOrClass));
}

const tokenSteps = (el: Element, isGenerated: IsGenerated) => [
  ...attributeSteps(el),
  ...hrefSteps(el),
  ...nameSteps(el, isGenerated),
];

/** The tag and the place among same-tag siblings, but not for the card: its siblings are the other cards. */
function structuralSteps(el: Element, card: Element): Candidate[] {
  const tag = el.localName;
  const steps = [step(tag, Tier.tag)];
  const siblings = el.parentElement ? [...el.parentElement.children].filter((child) => child.localName === tag) : [];
  if (el === card || siblings.length < 2) return steps;
  const at = (position: string) => step(`${tag}:${position}`, Tier.position);
  const index = siblings.indexOf(el);
  if (index === 0) return [...steps, at('first-of-type')];
  steps.push(at(`nth-of-type(${index + 1})`));
  return index === siblings.length - 1 ? [...steps, at('last-of-type')] : steps;
}

function join(parts: Candidate[], combinator: string): Candidate {
  const text = (from: number) =>
    parts
      .slice(from)
      .map((part) => part.selector)
      .join(combinator);
  return {
    selector: text(0),
    tiers: parts.flatMap((part) => part.tiers),
    suffixes: parts
      .map((_, i) => text(i))
      .slice(1)
      .reverse(),
  };
}

/** One step from each list, in every combination: [[a, b], [c]] gives "a c" and "b c". */
function chains(lists: Candidate[][], combinator: string): Candidate[] {
  const paths = lists.reduce<Candidate[][]>(
    (heads, steps) => heads.flatMap((head) => steps.map((step) => [...head, step])),
    [[]],
  );
  return paths.map((parts) => join(parts, combinator));
}

/**
 * Its own steps, a chain from its parent and grandparent, its tag after its previous sibling, or an own step under
 * a token of a farther ancestor, up to the card itself.
 */
export function elementCandidates(el: Element, card: Element, isGenerated: IsGenerated): Candidate[] {
  const stepsOf = (node: Element) => [...tokenSteps(node, isGenerated), ...structuralSteps(node, card)];
  const structure = structuralSteps(el, card);
  const own = stepsOf(el);
  const ancestors: Element[] = [];
  for (let node = el; node !== card && node.parentElement; node = node.parentElement) {
    ancestors.push(node.parentElement);
  }
  const [parent, grandparent, ...farther] = ancestors;
  const parentSteps = parent ? stepsOf(parent) : [];
  const previous = el === card ? null : el.previousElementSibling;
  const anchors = [grandparent, ...farther].filter((node) => node !== undefined);
  return [
    ...own,
    ...chains([parentSteps, structure], ' > '),
    ...(grandparent ? chains([structuralSteps(grandparent, card), parentSteps, structure], ' > ') : []),
    ...(previous ? chains([stepsOf(previous), structure], ' + ') : []),
    ...chains([anchors.flatMap((anchor) => tokenSteps(anchor, isGenerated)), own], ' '),
  ];
}

function compareTiers(a: number[], b: number[]): number {
  const x = [...a].sort((m, n) => m - n);
  const y = [...b].sort((m, n) => m - n);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i]! - y[i]!;
  return x.length - y.length;
}

/** Most stable first: by the most stable part, then the next, then fewer parts and shorter text. */
export const byStability = (a: Candidate, b: Candidate) =>
  compareTiers(a.tiers, b.tiers) || a.selector.length - b.selector.length;
