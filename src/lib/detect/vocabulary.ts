import { fold } from '../matching/normalize';
import { withoutLeadingDate } from '../dates';
import { VOCABULARY } from '../vocabulary/languages';

const words = (text: string) =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const JOB_STEMS = VOCABULARY.jobStems.map(fold);
const JOB_WORDS = new Set(VOCABULARY.jobWords.map(fold));
const PLACES = new Set(VOCABULARY.places.map(fold));

export const textTokens = (text: string) => words(text).filter((word) => word.length > 1);

export const hasJobWord = (text: string) =>
  words(text).some((word) => JOB_WORDS.has(word) || JOB_STEMS.some((stem) => word.startsWith(stem)));

export function looksLikePlace(text: string): boolean {
  const first = words(text)[0];
  return !!first && (PLACES.has(first) || /^\d{2}-\d{3}/.test(text.trim()));
}

export function looksNumeric(text: string): boolean {
  const digits = text.replace(/\D/g, '').length;
  const letters = text.replace(/[^\p{L}]/gu, '').length;
  return digits > 0 && (digits >= letters || /\d.*(zł|pln|eur|usd|gbp|€|\$|£)|(€|\$|£)\s*\d/i.test(text));
}

const APPLIED_TAIL_WORDS = 3;

function leadingPhrase(phrases: string[][], tailWords: number): (text: string) => number {
  return (text) => {
    const tokens = words(withoutLeadingDate(text));
    const tail = tokens.filter((word) => !/\d/.test(word)).length;
    const found = phrases.find(
      (phrase) => tail <= phrase.length + tailWords && phrase.every((word, i) => tokens[i] === word),
    );
    return found?.length ?? 0;
  };
}

export const appliedPhraseLength = leadingPhrase(VOCABULARY.appliedMarkers.map(words), APPLIED_TAIL_WORDS);

export const isAppliedLabel = (text: string) => appliedPhraseLength(text) > 0;

const applyPhraseLength = leadingPhrase(VOCABULARY.applyButtons.map(words), 0);

export const isApplyLabel = (text: string) => applyPhraseLength(text) > 0;
