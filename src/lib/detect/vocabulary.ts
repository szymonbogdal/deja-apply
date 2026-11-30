import { fold } from '../matching/normalize';

/** Word beginnings, so that one entry covers Polish inflection ("programista", "programistka", "programisty"). */
const JOB_STEMS = [
  'administrat',
  'analityk',
  'analyst',
  'architect',
  'architekt',
  'asystent',
  'assistant',
  'audytor',
  'auditor',
  'backend',
  'barist',
  'consultant',
  'controller',
  'coordinator',
  'designer',
  'develop',
  'devops',
  'doradc',
  'dyrektor',
  'director',
  'elektryk',
  'engineer',
  'ekspert',
  'expert',
  'frontend',
  'fullstack',
  'grafik',
  'handlow',
  'inzynier',
  'kasjer',
  'kelner',
  'kierown',
  'kierowc',
  'konsultant',
  'kontroler',
  'koordynator',
  'ksiegow',
  'kucharz',
  'magazyn',
  'manager',
  'menadzer',
  'menedzer',
  'mechanik',
  'monter',
  'nauczyciel',
  'officer',
  'opiekun',
  'operator',
  'pielegniar',
  'pracownik',
  'praktykant',
  'programist',
  'programmer',
  'projektant',
  'przedstawiciel',
  'recruiter',
  'redaktor',
  'referent',
  'rekruter',
  'representative',
  'scientist',
  'specialist',
  'specjalist',
  'spawacz',
  'spedytor',
  'sprzataj',
  'sprzedaw',
  'stazyst',
  'technician',
  'technik',
  'tester',
  'tlumacz',
  'translator',
  'trener',
  'trainer',
];

const JOB_WORDS = new Set([
  'agent',
  'driver',
  'head',
  'intern',
  'junior',
  'lead',
  'leader',
  'lider',
  'master',
  'mid',
  'owner',
  'principal',
  'regular',
  'senior',
  'staff',
  'writer',
]);

/** Large Polish cities and work modes: the texts most often mistaken for a company. */
const PLACES = new Set([
  'bialystok',
  'bielsko',
  'bydgoszcz',
  'czestochowa',
  'gdansk',
  'gdynia',
  'gliwice',
  'katowice',
  'kielce',
  'krakow',
  'lodz',
  'lublin',
  'olsztyn',
  'opole',
  'poznan',
  'radom',
  'rzeszow',
  'sopot',
  'szczecin',
  'torun',
  'warszawa',
  'wroclaw',
  'zielona',
  'polska',
  'poland',
  'europe',
  'remote',
  'zdalnie',
  'zdalna',
  'hybrid',
  'hybrydowo',
  'hybrydowa',
  'stacjonarnie',
  'stacjonarna',
  'onsite',
]);

const words = (text: string) =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

export const textTokens = (text: string) => words(text).filter((word) => word.length > 1);

export const hasJobWord = (text: string) =>
  words(text).some((word) => JOB_WORDS.has(word) || JOB_STEMS.some((stem) => word.startsWith(stem)));

export function looksLikePlace(text: string): boolean {
  const first = words(text)[0];
  return !!first && (PLACES.has(first) || /^\d{2}-\d{3}/.test(text.trim()));
}

/** Salaries, dates, counters: texts that are mostly digits or carry a currency. */
export function looksNumeric(text: string): boolean {
  const digits = text.replace(/\D/g, '').length;
  const letters = text.replace(/[^\p{L}]/gu, '').length;
  return digits > 0 && (digits >= letters || /\d.*(zł|pln|eur|usd|gbp|€|\$|£)|(€|\$|£)\s*\d/i.test(text));
}

const APPLIED_PHRASES = [
  'applied',
  'you applied',
  'already applied',
  'application sent',
  'application submitted',
  'aplikowano',
  'aplikowales',
  'aplikowalas',
  'zaaplikowano',
  'zaaplikowales',
  'zaaplikowalas',
  'juz aplikowales',
  'juz aplikowalas',
  'aplikacja wyslana',
  'aplikacja zlozona',
  'zlozono aplikacje',
  'wyslano aplikacje',
  'cv wyslane',
  'wyslano cv',
].map((phrase) => phrase.split(' '));

/** A few words may follow the phrase ("Applied 3 days ago"); more means a sentence or a title that merely starts so. */
const APPLIED_TAIL_WORDS = 3;

const APPLY_PHRASES = [
  'apply',
  'apply now',
  'easy apply',
  'quick apply',
  'apply for this job',
  'apply for this position',
  'apply for this offer',
  'apply on company website',
  'apply on company site',
  'apply on employer website',
  'aplikuj',
  'aplikuj teraz',
  'aplikuj szybko',
  'aplikuj juz teraz',
  'aplikuj na stronie pracodawcy',
  'aplikuj na ogloszenie',
  'zaaplikuj',
  'zaaplikuj teraz',
  'szybka aplikacja',
  'wyslij cv',
  'wyslij aplikacje',
  'wyslij zgloszenie',
].map((phrase) => phrase.split(' '));

function phraseLabel(phrases: string[][], tailWords: number): (text: string) => boolean {
  return (text) => {
    const letters = words(text).filter((word) => !/\d/.test(word));
    return phrases.some(
      (phrase) => letters.length <= phrase.length + tailWords && phrase.every((word, i) => letters[i] === word),
    );
  };
}

export const isAppliedLabel = phraseLabel(APPLIED_PHRASES, APPLIED_TAIL_WORDS);

export const isApplyLabel = phraseLabel(APPLY_PHRASES, 0);
