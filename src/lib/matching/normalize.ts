const SPECIAL_CHARS: Record<string, string> = {
  ł: 'l',
  ø: 'o',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  đ: 'd',
  ı: 'i',
};

/** Lowercase without diacritics. Letters like `ł` have no decomposition, so they are mapped by hand. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/[łøßæœđı]/g, (c) => SPECIAL_CHARS[c] ?? c);
}

function tokenize(text: string): string[] {
  return text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

const phrase = (s: string) => s.split(' ');
const longestFirst = (a: string[], b: string[]) => b.length - a.length;

/** Long, unambiguous legal forms, removed anywhere in the name. */
const LEGAL_ANYWHERE: string[][] = [
  'spolka z ograniczona odpowiedzialnoscia',
  'prosta spolka akcyjna',
  'spolka komandytowo akcyjna',
  'spolka akcyjna',
  'spolka komandytowa',
  'spolka jawna',
  'spolka partnerska',
  'spolka cywilna',
  'spolka z o o',
  'spolka z oo',
  'sp z o o',
  'sp z oo',
  'sp zo o',
  'sp zoo',
  'spzoo',
  's k a',
  'sp k',
  'sp j',
  'sp p',
  'w organizacji',
  'w likwidacji',
  'oddzial w polsce',
]
  .map(phrase)
  .sort(longestFirst);

/** Short legal forms, removed only from the end of the name, repeatedly ("GmbH & Co. KG"). */
const LEGAL_TAIL: string[][] = [
  'sa',
  's a',
  'ska',
  'spk',
  'psa',
  'p s a',
  'sp',
  'sc',
  's c',
  'ltd',
  'limited',
  'gmbh',
  'mbh',
  'inc',
  'llc',
  'llp',
  'lp',
  'plc',
  'corp',
  'corporation',
  'co',
  'ag',
  'kg',
  'se',
  'bv',
  'b v',
  'nv',
  'n v',
  'sro',
  's r o',
  'srl',
  's r l',
  'sarl',
  'sas',
  'spa',
  's p a',
  'oy',
  'ab',
  'as',
  'aps',
  'pte',
  'pty',
]
  .map(phrase)
  .sort(longestFirst);

function startsWithAt(tokens: string[], at: number, words: string[]): boolean {
  if (at + words.length > tokens.length) return false;
  return words.every((w, i) => tokens[at + i] === w);
}

function removeAnywhere(tokens: string[], phrases: string[][]): string[] {
  const out: string[] = [];
  let skip = 0;
  for (const [i, token] of tokens.entries()) {
    if (skip > 0) {
      skip--;
      continue;
    }
    const hit = phrases.find((p) => startsWithAt(tokens, i, p));
    if (hit) skip = hit.length - 1;
    else out.push(token);
  }
  return out;
}

function removeTail(tokens: string[], phrases: string[][]): string[] {
  const out = [...tokens];
  let changed = true;
  while (changed && out.length > 0) {
    changed = false;
    for (const p of phrases) {
      // Keep at least one token: a company may be called just "AB".
      if (out.length > p.length && startsWithAt(out, out.length - p.length, p)) {
        out.splice(out.length - p.length, p.length);
        changed = true;
        break;
      }
    }
  }
  return out;
}

export function normalizeCompany(name: string): string {
  const tokens = tokenize(fold(name));
  let result = removeAnywhere(tokens, LEGAL_ANYWHERE);
  result = removeTail(result, LEGAL_TAIL);
  // A name made only of a legal form keeps its tokens: an empty key would match nothing.
  if (result.length === 0) result = tokens;
  return result.join(' ');
}

export const hasLegalForm = (name: string) => normalizeCompany(name) !== tokenize(fold(name)).join(' ');

const GENDER_WORD = '(?:[kmfdnxwh*]|div|inna|inne|she|he|they|her|him|them)';
/** "(k/m)", "(K/M/N)", "(m/f/d)", "(she/he/they)", "(m/w/div)" */
const GENDER_PAREN = new RegExp(`\\(\\s*${GENDER_WORD}(?:\\s*[/|,\\\\]\\s*${GENDER_WORD})+\\s*\\)`, 'gu');
/** "k/m/x", "m/f/d" without parentheses. Single letters only, so that "UX/UI" stays. */
const GENDER_BARE = /(^|[^\p{L}\p{N}])[kmfdnxw*](?:\s*\/\s*[kmfdnxw*]){1,3}(?=$|[^\p{L}\p{N}])/gu;
const GENDER_PHRASES = /\((?:all genders|any gender|wszystkie plcie)\)/gu;

/** Technologies that would collapse into a single letter once punctuation is removed. */
function replaceTech(text: string): string {
  return text
    .replace(/c\+\+/g, ' cpp ')
    .replace(/(^|[^\p{L}\p{N}])c#/gu, '$1 csharp ')
    .replace(/(^|[^\p{L}\p{N}])f#/gu, '$1 fsharp ')
    .replace(/(^|[^\p{L}\p{N}])\.net(?![\p{L}\p{N}])/gu, '$1 dotnet ');
}

function removeGenderMarkers(text: string): string {
  return text.replace(GENDER_PHRASES, ' ').replace(GENDER_PAREN, ' ').replace(GENDER_BARE, '$1 ');
}

export function hasGenderMarker(title: string): boolean {
  const text = fold(title);
  return removeGenderMarkers(text) !== text;
}

export function normalizeTitle(title: string): string {
  let text = fold(title);
  text = replaceTech(text);
  text = removeGenderMarkers(text);
  return tokenize(text).join(' ');
}

export function titleTokens(titleKey: string): Set<string> {
  return new Set(titleKey.split(' ').filter(Boolean));
}
