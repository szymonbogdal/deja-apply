import { en } from './en';
import { pl } from './pl';
import type { Vocabulary } from './types';

const LANGUAGES: Vocabulary[] = [pl, en];

function grouped<K extends string>(groups: Record<K, string[]>[]): Record<K, string[]> {
  const keys = Object.keys(groups[0]!) as K[];
  return Object.fromEntries(keys.map((key) => [key, groups.flatMap((group) => group[key])])) as Record<K, string[]>;
}

export const VOCABULARY: Vocabulary = {
  applyButtons: LANGUAGES.flatMap((v) => v.applyButtons),
  appliedMarkers: LANGUAGES.flatMap((v) => v.appliedMarkers),
  jobStems: LANGUAGES.flatMap((v) => v.jobStems),
  jobWords: LANGUAGES.flatMap((v) => v.jobWords),
  places: LANGUAGES.flatMap((v) => v.places),
  daysBack: Object.assign({}, ...LANGUAGES.map((v) => v.daysBack)) as Record<string, number>,
  dateUnits: grouped(LANGUAGES.map((v) => v.dateUnits)),
  dateAgo: LANGUAGES.flatMap((v) => v.dateAgo),
  dateOne: LANGUAGES.flatMap((v) => v.dateOne),
  seniority: grouped(LANGUAGES.map((v) => v.seniority)),
  legalForms: LANGUAGES.flatMap((v) => v.legalForms),
  legalFormsAtEnd: LANGUAGES.flatMap((v) => v.legalFormsAtEnd),
  allGenders: LANGUAGES.flatMap((v) => v.allGenders),
};
