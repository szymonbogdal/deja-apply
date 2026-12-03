import { fold } from '../matching/normalize';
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

function phraseLabel(phrases: string[][], tailWords: number): (text: string) => boolean {
  return (text) => {
    const letters = words(text).filter((word) => !/\d/.test(word));
    return phrases.some(
      (phrase) => letters.length <= phrase.length + tailWords && phrase.every((word, i) => letters[i] === word),
    );
  };
}

export const isAppliedLabel = phraseLabel(VOCABULARY.appliedMarkers.map(words), APPLIED_TAIL_WORDS);

export const isApplyLabel = phraseLabel(VOCABULARY.applyButtons.map(words), 0);
