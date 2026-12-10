import { fold, tokenize, words } from '../matching/normalize';
import { withoutLeadingDate } from '../dates';
import { VOCABULARY } from '../vocabulary/languages';

const JOB_STEMS = VOCABULARY.jobStems.map(fold);
const JOB_WORDS = new Set(VOCABULARY.jobWords.map(fold));
const PLACES = new Set(VOCABULARY.places.map(fold));

export const textTokens = (text: string) => words(text).filter((word) => word.length > 1);

export function pathWords(url: URL): string[] {
  try {
    return textTokens(decodeURIComponent(url.pathname));
  } catch {
    return textTokens(url.pathname);
  }
}

export const hasJobWord = (text: string) =>
  words(text).some((word) => JOB_WORDS.has(word) || JOB_STEMS.some((stem) => word.startsWith(stem)));

const POSTAL_CODE = /^\d{2}-\d{3}/;
const PRICE = /\d.*(zł|pln|eur|usd|gbp|€|\$|£)|(€|\$|£)\s*\d/i;

export function looksLikePlace(text: string): boolean {
  const first = words(text)[0];
  return !!first && (PLACES.has(first) || POSTAL_CODE.test(text.trim()));
}

export function looksNumeric(text: string): boolean {
  const digits = text.replace(/\D/g, '').length;
  const letters = text.replace(/[^\p{L}]/gu, '').length;
  return digits > 0 && (digits >= letters || PRICE.test(text));
}

const APPLIED_TAIL_WORDS = 3;

const withoutNumbers = (tokens: string[]) => tokens.filter((word) => !/\d/.test(word));

function leadingPhrase(phrases: string[][], tailWords: number): (text: string) => number {
  return (text) => {
    const tokens = words(withoutLeadingDate(text));
    const tail = withoutNumbers(tokens).length;
    const found = phrases.find(
      (phrase) => tail <= phrase.length + tailWords && phrase.every((word, i) => tokens[i] === word),
    );
    return found?.length ?? 0;
  };
}

const appliedPhraseLength = leadingPhrase(VOCABULARY.appliedMarkers.map(words), APPLIED_TAIL_WORDS);

export const isAppliedLabel = (text: string) => appliedPhraseLength(text) > 0;

/** The words of the label that say "applied", as written: "Already applied" from "Already applied 3 days ago". */
export function appliedPhrase(label: string): string | null {
  const length = appliedPhraseLength(label);
  return length ? tokenize(withoutLeadingDate(label)).slice(0, length).join(' ') : null;
}

const applyPhraseLength = leadingPhrase(VOCABULARY.applyButtons.map(words), 0);

export const isApplyLabel = (text: string) => applyPhraseLength(text) > 0;
