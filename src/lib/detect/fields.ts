import { cleanText } from '../extract/dom';
import { fold } from '../matching/normalize';
import { buildSlots, type Slot } from './slots';
import { traitReader, TRAITS, type CardContext, type Traits } from './traits';
import type { Confidence } from './types';

type Weights = Partial<Traits>;
type TraitsOf = (el: Element, card: number) => Traits;

interface Field {
  elements: (Element | undefined)[];
  confidence: Confidence;
}

const TITLE_WEIGHTS: Weights = {
  jobWord: 2,
  gender: 2,
  heading: 1.5,
  titleHint: 1.5,
  offerLink: 1.5,
  linkLabel: 1,
  slug: 1,
  companyHint: -2,
  companyLink: -2,
  logo: -1.5,
  besideImage: -1,
  legal: -2,
  known: -2,
  place: -2,
  numeric: -2,
  long: -2,
};

const COMPANY_WEIGHTS: Weights = {
  legal: 2,
  logo: 2,
  besideImage: 1.5,
  companyHint: 2,
  companyLink: 2,
  known: 2,
  linkLabel: 0.5,
  offerLink: -1,
  slug: 0.5,
  jobWord: -2,
  gender: -2,
  titleHint: -1.5,
  place: -2,
  numeric: -2,
  long: -2,
};

interface SlotFeatures {
  traits: Traits;
  coverage: number;
  distinct: number;
}

function measure(slot: Slot, traitsOf: TraitsOf): SlotFeatures {
  const traits = Object.fromEntries(TRAITS.map((trait) => [trait, 0])) as Traits;
  const values = new Set<string>();
  let count = 0;
  slot.elements.forEach((el, i) => {
    if (!el) return;
    count++;
    values.add(fold(cleanText(el.textContent)));
    const own = traitsOf(el, i);
    for (const trait of TRAITS) traits[trait] += own[trait];
  });
  for (const trait of TRAITS) traits[trait] /= count || 1;
  return { traits, coverage: count / slot.elements.length, distinct: values.size / (count || 1) };
}

const evidence = (traits: Traits, weights: Weights) =>
  TRAITS.reduce((sum, trait) => sum + (weights[trait] ?? 0) * traits[trait], 0);

const titleScore = (f: SlotFeatures) => evidence(f.traits, TITLE_WEIGHTS) * f.coverage * f.distinct;

/** Several offers of one employer are common, so a company repeats more than a title does. */
const companyScore = (f: SlotFeatures) =>
  evidence(f.traits, COMPANY_WEIGHTS) * f.coverage * Math.min(1, f.distinct / 0.3);

const textAt = (slot: Slot, i: number) => fold(cleanText(slot.elements[i]?.textContent));

/** The same text shown twice (e.g. for desktop and mobile) does not compete with itself. */
function sameValues(a: Slot, b: Slot): boolean {
  const both = a.elements.map((_, i) => i).filter((i) => a.elements[i] && b.elements[i]);
  return both.length > 0 && both.filter((i) => textAt(a, i) === textAt(b, i)).length >= 0.8 * both.length;
}

interface Ranked {
  slot: Slot;
  score: number;
  rival: number;
}

function best(slots: Slot[], features: Map<Slot, SlotFeatures>, score: (f: SlotFeatures) => number): Ranked | null {
  const ranked = slots.map((slot) => ({ slot, score: score(features.get(slot)!) })).sort((a, b) => b.score - a.score);
  const top = ranked[0];
  if (!top || top.score <= 0) return null;
  const rival = ranked.find((other) => other !== top && !sameValues(other.slot, top.slot));
  return { ...top, rival: Math.max(0, rival?.score ?? 0) };
}

const overlaps = (a: Element | undefined, b: Element | undefined) => !!a && !!b && (a.contains(b) || b.contains(a));

const FILL_EVIDENCE = 3;

/**
 * A featured card may keep a field in a place of its own that no other card shares. Such a gap is filled with the
 * card's element that has strong evidence for the field on its own, or left empty.
 */
function fillGaps(
  slot: Slot,
  slots: Slot[],
  weights: Weights,
  traitsOf: TraitsOf,
  taken: (Element | undefined)[] = [],
): (Element | undefined)[] {
  return slot.elements.map((el, i) => {
    if (el) return el;
    let found: Element | undefined;
    let strongest = FILL_EVIDENCE;
    for (const other of slots) {
      const candidate = other.elements[i];
      if (!candidate || overlaps(candidate, taken[i])) continue;
      const score = evidence(traitsOf(candidate, i), weights);
      if (score >= strongest) [found, strongest] = [candidate, score];
    }
    return found;
  });
}

const coverageOf = (elements: (Element | undefined)[]) => elements.filter(Boolean).length / elements.length;

/** Titles without job words mean the list is not one of job offers, whatever its fields look like. */
const JOB_LIST = 0.25;

function titleConfidence({ score, rival }: Ranked, elements: (Element | undefined)[], jobWords: number): Confidence {
  const coverage = coverageOf(elements);
  if (jobWords < JOB_LIST || coverage < 0.3) return 'low';
  return coverage >= 0.8 && jobWords >= 0.5 && score >= 2 * rival ? 'high' : 'medium';
}

function companyConfidence({ score, rival }: Ranked, elements: (Element | undefined)[], jobList: boolean): Confidence {
  const coverage = coverageOf(elements);
  if (!jobList || coverage < 0.3 || score < 0.5) return 'low';
  return coverage >= 0.6 && score >= 1.5 && score >= 2 * rival ? 'high' : 'medium';
}

function analyse(contexts: CardContext[], known: Set<string>) {
  const traitsOf = traitReader(contexts, known);
  const slots = buildSlots(contexts.map((context) => context.card));
  const features = new Map(slots.map((slot) => [slot, measure(slot, traitsOf)]));
  return { slots, features, traitsOf };
}

export function pickTitles(contexts: CardContext[], known: Set<string>): (Field & { jobList: boolean }) | null {
  const { slots, features, traitsOf } = analyse(contexts, known);
  const ranked = best(slots, features, titleScore);
  if (!ranked) return null;
  const elements = fillGaps(ranked.slot, slots, TITLE_WEIGHTS, traitsOf);
  const jobWords = features.get(ranked.slot)!.traits.jobWord;
  return { elements, confidence: titleConfidence(ranked, elements, jobWords), jobList: jobWords >= JOB_LIST };
}

/** Meant for the cards that have a title, so that cards left out of the result do not decide the company. */
export function pickCompanies(
  contexts: CardContext[],
  titles: Element[],
  known: Set<string>,
  jobList: boolean,
): Field | null {
  const { slots, features, traitsOf } = analyse(contexts, known);
  const others = slots.filter((slot) => !slot.elements.some((el, i) => overlaps(el, titles[i])));
  const ranked = best(others, features, companyScore);
  if (!ranked) return null;
  const elements = fillGaps(ranked.slot, others, COMPANY_WEIGHTS, traitsOf, titles);
  return { elements, confidence: companyConfidence(ranked, elements, jobList) };
}
