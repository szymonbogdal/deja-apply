import { describe, expect, it } from 'vitest';
import { normalizeCompany, normalizeTitle } from '@/lib/matching/normalize';

describe('normalizeCompany', () => {
  describe('ignores case and diacritics', () => {
    it.each([
      ['ŻÓŁTA Łódź Spółka', 'zolta lodz spolka'],
      ['Zażółć Gęślą Jaźń', 'zazolc gesla jazn'],
      ['Øresund Straße Æble Œuvre', 'oresund strasse aeble oeuvre'],
      ['Développement Logiciel', 'developpement logiciel'],
      ['ﬁnance', 'finance'],
      ['Acme™', 'acme'],
      ['ACME℠ Solutions', 'acme solutions'],
    ])('%s → %s', (input, expected) => {
      expect(normalizeCompany(input)).toBe(expected);
    });
  });

  describe('names seen on pracuj.pl and justjoin.it', () => {
    it.each([
      ['Ideamotive', 'ideamotive'],
      ['BLUE-NOTE SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ', 'blue note'],
      ['STRIX POLAND SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ', 'strix poland'],
      ['UNITY-T GROUP sp. z o.o. sp.k.', 'unity t group'],
      ['RUBLON sp. z o.o.', 'rublon'],
      ['YOUR ITEAMS sp. z o.o.', 'your iteams'],
      ['Antal Sp. z o.o.', 'antal'],
      ['Primesoft Polska Sp. z o.o.', 'primesoft polska'],
      ['Logintrade S.A.', 'logintrade'],
      ['JobLeads GmbH', 'jobleads'],
      ['Lumicode Sp. z o.o. (Pentacomp Group)', 'lumicode pentacomp group'],
      ['GRUPA ESPRZEDAŻ Ł. SADŁOWSKI, M. WIEKIERA SPÓŁKA KOMANDYTOWA', 'grupa esprzedaz l sadlowski m wiekiera'],
      ['P&P Solutions', 'p p solutions'],
      ['Ingenious.Build', 'ingenious build'],
      ['N-iX', 'n ix'],
      ['emagine Polska', 'emagine polska'],
    ])('%s → %s', (input, expected) => {
      expect(normalizeCompany(input)).toBe(expected);
    });
  });

  describe('gives one key for the same company written differently', () => {
    it.each([
      ['UPVANTA SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ', 'Upvanta sp. z o.o.'],
      ['SORIGO Sp. z o.o.', 'Sorigo'],
      ['RUBLON sp. z o.o.', 'Rublon'],
      ['UNITY-T GROUP sp. z o.o. sp.k.', 'Unity-t Group Sp. z o.o. Sp.k.'],
      ['SINGU', 'Singu'],
      ['ŻABKA POLSKA', 'Zabka Polska'],
      ['Foo Sp. z o.o.', 'Foo Sp. z o.o.'],
      ['Foo', 'Foo – Sp. z o.o.'],
    ])('%s = %s', (a, b) => {
      expect(normalizeCompany(a)).toBe(normalizeCompany(b));
    });
  });

  describe('removes legal forms', () => {
    it.each([
      'Foo sp. z o.o.',
      'Foo Sp. z o. o.',
      'Foo SP Z O O',
      'Foo sp. z oo',
      'Foo sp. zoo',
      'Foo spzoo',
      'Foo sp.zo.o.',
      'Foo spółka z o.o.',
      'Foo spółka akcyjna',
      'Foo prosta spółka akcyjna',
      'Foo SPÓŁKA KOMANDYTOWO-AKCYJNA',
      'Foo S.K.A.',
      'Foo sp. z o.o. S.K.A.',
      'Foo sp. z o.o. sp. k.',
      'Foo spółka komandytowa',
      'Foo spółka jawna',
      'Foo sp.j.',
      'Foo sp. p.',
      'Foo S.C.',
      'Foo S.A.',
      'Foo SA',
      'Foo P.S.A.',
      'Foo PSA',
      'Foo w likwidacji',
      'Foo w organizacji',
      'Foo Sp. z o.o. Oddział w Polsce',
      'Foo Ltd.',
      'Foo Limited',
      'Foo Pty Ltd',
      'Foo Inc',
      'Foo Corp.',
      'Foo LLC',
      'Foo GmbH',
      'Foo GmbH & Co. KG',
      'Foo AG',
      'Foo SE',
      'Foo B.V.',
      'Foo N.V.',
      'Foo s.r.o.',
      'Foo S.r.l.',
      'Foo S.p.A.',
      'Foo AB',
      'Foo Oy',
    ])('%s → foo', (input) => {
      expect(normalizeCompany(input)).toBe('foo');
    });

    it('keeps the rest of the name around a legal form in the middle', () => {
      expect(normalizeCompany('Foo Polska sp. z o.o. w organizacji')).toBe('foo polska');
      expect(normalizeCompany('XYZ spółka akcyjna Oddział w Polsce')).toBe('xyz');
    });
  });

  describe('does not remove parts of a real name', () => {
    it.each([
      ['AS Global Systems', 'as global systems'],
      ['Ab Initio', 'ab initio'],
      ['SA Recycling Polska', 'sa recycling polska'],
      ['Spark', 'spark'],
      ['Spółdzielnia Pracy Foo', 'spoldzielnia pracy foo'],
      ['Foo Group', 'foo group'],
      ['Foo Holding', 'foo holding'],
      ['Coca-Cola HBC', 'coca cola hbc'],
      ['foo.pl', 'foo pl'],
    ])('%s → %s', (input, expected) => {
      expect(normalizeCompany(input)).toBe(expected);
    });
  });

  describe('never returns an empty key for a non-empty name', () => {
    it.each([
      ['AB', 'ab'],
      ['AS', 'as'],
      ['Inc.', 'inc'],
      ['S.A.', 's a'],
      ['Sp. z o.o.', 'sp z o o'],
    ])('%s → %s', (input, expected) => {
      expect(normalizeCompany(input)).toBe(expected);
    });
  });

  it.each(['', '   ', '–', '()'])('returns an empty key for %j', (input) => {
    expect(normalizeCompany(input)).toBe('');
  });
});

describe('normalizeTitle', () => {
  describe('titles seen on pracuj.pl and justjoin.it', () => {
    it.each([
      ['Mid PHP Developer (k/m) - e-commerce / SaaS', 'mid php developer e commerce saas'],
      ['Mid PHP Developer (k/m), e-commerce / SaaS', 'mid php developer e commerce saas'],
      ['PHP Developer (m/k)', 'php developer'],
      ['Fullstack Developer – PHP / React (K/M/N)', 'fullstack developer php react'],
      ['Frontend Developer (HTML / JavaScript / PHP)', 'frontend developer html javascript php'],
      ['Full Stack Developer PHP, Symfony, TypeScript', 'full stack developer php symfony typescript'],
      ['Młodszy Programista PHP (k/m)', 'mlodszy programista php'],
      ['IT  Consultant – PHP / Symfony / React.js', 'it consultant php symfony react js'],
      ['Tech lead (PHP+React)', 'tech lead php react'],
      ['Senior/Lead PHP Engineer with AI Skills', 'senior lead php engineer with ai skills'],
      ['Développeur PHP', 'developpeur php'],
      ['Salesforce™ Developer', 'salesforce developer'],
    ])('%s → %s', (input, expected) => {
      expect(normalizeTitle(input)).toBe(expected);
    });
  });

  describe('removes gender markers', () => {
    it.each([
      'Developer (k/m)',
      'Developer (K/M)',
      'Developer (K / M)',
      'Developer (m/k)',
      'Developer (K/M/N)',
      'Developer (M/K/N)',
      'Developer (k/m/x)',
      'Developer (K/M/*)',
      'Developer (m/f/d)',
      'Developer (f/m/x)',
      'Developer (m/w/d)',
      'Developer (w/m/d)',
      'Developer (m/w/div)',
      'Developer (she/he/they)',
      'Developer (he/she)',
      'Developer (m|f|d)',
      'Developer (m, f, d)',
      'Developer (all genders)',
      'Developer (any gender)',
      'Developer (wszystkie płcie)',
      'Developer [k/m]',
      'Developer k/m',
      'Developer K/M/X',
      'Developer – k/m',
      'Developer m/f/d',
    ])('%s → developer', (input) => {
      expect(normalizeTitle(input)).toBe('developer');
    });

    it('keeps the words around the marker', () => {
      expect(normalizeTitle('DevOps Engineer (k/m) | Remote')).toBe('devops engineer remote');
      expect(normalizeTitle('Developer (m/f/d) – Berlin')).toBe('developer berlin');
      expect(normalizeTitle('Junior .NET Developer (K/M)')).toBe('junior dotnet developer');
    });
  });

  describe('keeps slashes and single letters that are not gender markers', () => {
    it.each([
      ['UX/UI Designer', 'ux ui designer'],
      ['CI/CD Engineer', 'ci cd engineer'],
      ['A/B Testing Specialist', 'a b testing specialist'],
      ['QA/QC Inspector', 'qa qc inspector'],
      ['Front-end/Back-end Developer', 'front end back end developer'],
      ['C Developer', 'c developer'],
      ['R Developer', 'r developer'],
      ['Product Owner (PO)', 'product owner po'],
    ])('%s → %s', (input, expected) => {
      expect(normalizeTitle(input)).toBe(expected);
    });
  });

  describe('keeps technologies that punctuation would erase', () => {
    it.each([
      ['C++ Developer', 'cpp developer'],
      ['C++ / C Developer', 'cpp c developer'],
      ['C++/C# Developer', 'cpp csharp developer'],
      ['C# Developer', 'csharp developer'],
      ['C#.NET Developer', 'csharp dotnet developer'],
      ['F# Developer', 'fsharp developer'],
      ['.NET Core Developer', 'dotnet core developer'],
      ['Software Developer (PHP/.NET) | Information Security', 'software developer php dotnet information security'],
      ['Objective-C Developer', 'objective c developer'],
      ['Node.js Developer', 'node js developer'],
    ])('%s → %s', (input, expected) => {
      expect(normalizeTitle(input)).toBe(expected);
    });

    it('tells C, C++ and C# apart', () => {
      const keys = ['C Developer', 'C++ Developer', 'C# Developer'].map(normalizeTitle);
      expect(new Set(keys).size).toBe(3);
    });
  });

  it.each(['', '   ', '(k/m)', ' - / | '])('returns an empty key for %j', (input) => {
    expect(normalizeTitle(input)).toBe('');
  });
});
