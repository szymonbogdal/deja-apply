import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Catalog = Record<string, { message: string; description?: string }>;

const PLURAL_FORM = /^(.+)_(zero|one|two|few|many|other)$/;
const SUBSTITUTION = /\$\d/g;
const MARKUP = /<\/?(?:b|code)>|<br>/g;

const pluralBase = (key: string) => PLURAL_FORM.exec(key)?.[1];
const sorted = (items: Iterable<string>) => [...items].sort().join(' ');
const substitutions = (message: string) => new Set(message.match(SUBSTITUTION));

/**
 * What would show a wrong or empty text in `language`: Chrome falls back to the default catalog for a missing key,
 * but gives an empty string for a missing plural form, and drops a substitution the message does not mention.
 */
function catalogProblems(reference: Catalog, catalog: Catalog, language: string): string[] {
  const problems: string[] = [];
  const declared = catalog.language?.message;
  if (!declared || new Intl.Locale(declared).language !== language) {
    problems.push(`"language" is "${declared ?? ''}", not ${language}`);
  }
  const categories = declared ? new Intl.PluralRules(declared).resolvedOptions().pluralCategories : [];
  const forms = new Map<string, string[]>();
  for (const key of Object.keys(catalog)) {
    const base = pluralBase(key);
    if (base) forms.set(base, [...(forms.get(base) ?? []), key.slice(base.length + 1)]);
  }
  for (const [base, found] of forms) {
    if (sorted(found) !== sorted(categories)) {
      problems.push(`${base}: plural forms ${sorted(found)}, expected ${sorted(categories)}`);
    }
  }

  const referenceBases = new Set(Object.keys(reference).map((key) => pluralBase(key) ?? key));
  const bases = new Set(Object.keys(catalog).map((key) => pluralBase(key) ?? key));
  for (const base of referenceBases) if (!bases.has(base)) problems.push(`${base}: missing`);
  for (const base of bases) if (!referenceBases.has(base)) problems.push(`${base}: not in the reference catalog`);

  for (const [key, { message }] of Object.entries(catalog)) {
    const base = pluralBase(key);
    const original = reference[key] ?? reference[`${base}_other`];
    if (!original || key === 'language') continue;
    if (!message.trim()) problems.push(`${key}: empty`);
    const expected = substitutions(original.message);
    const found = substitutions(message);
    // A plural form may leave out the count itself, as in "jedna oferta".
    if (base && expected.has('$1')) found.add('$1');

    if (sorted(found) !== sorted(expected)) {
      problems.push(`${key}: substitutions ${sorted(found)}, expected ${sorted(expected)}`);
    }
    if (sorted(message.match(MARKUP) ?? []) !== sorted(original.message.match(MARKUP) ?? [])) {
      problems.push(`${key}: markup differs from the reference catalog`);
    }
  }
  return problems;
}

const LOCALES = new URL('../../public/_locales/', import.meta.url);
const read = (language: string): Catalog =>
  JSON.parse(readFileSync(new URL(`${language}/messages.json`, LOCALES), 'utf8')) as Catalog;
const languages = readdirSync(LOCALES);
const english = read('en');

describe('message catalogs', () => {
  it.each(languages)('%s matches the English catalog', (language) => {
    expect(catalogProblems(english, read(language), language)).toEqual([]);
  });
});

const messages = (entries: Record<string, string>): Catalog =>
  Object.fromEntries(Object.entries(entries).map(([key, message]) => [key, { message }]));

const reference = messages({
  language: 'en-GB',
  save: 'Save',
  offers_one: '$1 offer',
  offers_other: '$1 offers',
  inProgress_one: 'in progress',
  inProgress_other: 'in progress',
  appliedTo: 'Applied to $1 · $2',
  confirm: 'Treat <b>$1</b> as one company?',
});

const polish = {
  language: 'pl',
  save: 'Zapisz',
  offers_one: '$1 oferta',
  offers_few: '$1 oferty',
  offers_many: '$1 ofert',
  offers_other: '$1 oferty',
  inProgress_one: 'w toku',
  inProgress_few: 'w toku',
  inProgress_many: 'w toku',
  inProgress_other: 'w toku',
  appliedTo: 'Aplikacja do $1 · $2',
  confirm: 'Traktować <b>$1</b> jako jedną firmę?',
};

describe('catalogProblems', () => {
  it('accepts a complete translation', () => {
    expect(catalogProblems(reference, messages(polish), 'pl')).toEqual([]);
  });

  it('accepts the reference catalog itself', () => {
    expect(catalogProblems(reference, reference, 'en')).toEqual([]);
  });

  it('lets a plural form leave out the count', () => {
    expect(catalogProblems(reference, messages({ ...polish, offers_one: 'jedna oferta' }), 'pl')).toEqual([]);
  });

  it.each([
    ['a missing key', { save: undefined }, 'save: missing'],
    ['a key the reference does not have', { extra: 'Dodatkowy' }, 'extra: not in the reference catalog'],
    ['an empty message', { save: ' ' }, 'save: empty'],
    ['a missing "few" form', { offers_few: undefined }, 'offers: plural forms many one other'],
    ['English forms only', { offers_few: undefined, offers_many: undefined }, 'offers: plural forms one other'],
    ['a form the language does not have', { save_two: 'x' }, 'save: plural forms two'],
    ['a missing substitution', { appliedTo: 'Aplikacja do $1' }, 'appliedTo: substitutions $1, expected $1 $2'],
    ['a swapped-in substitution', { appliedTo: 'Aplikacja do $1 · $3' }, 'appliedTo: substitutions $1 $3'],
    ['a count in a plural without one', { inProgress_many: '$1 w toku' }, 'inProgress_many: substitutions $1,'],
    ['lost markup', { confirm: 'Traktować $1 jako jedną firmę?' }, 'confirm: markup differs'],
    ['other markup', { confirm: 'Traktować <code>$1</code> jako jedną firmę?' }, 'confirm: markup differs'],
    ['a wrong language', { language: 'en-GB' }, '"language" is "en-GB", not pl'],
    ['no language', { language: undefined }, '"language" is "", not pl'],
  ])('reports %s', (_, change: Record<string, string | undefined>, problem) => {
    const entries = Object.fromEntries(
      Object.entries({ ...polish, ...change }).filter((entry): entry is [string, string] => entry[1] !== undefined),
    );
    expect(catalogProblems(reference, messages(entries), 'pl')).toEqual(
      expect.arrayContaining([expect.stringContaining(problem)]),
    );
  });
});
