import { describe, expect, it } from 'vitest';
import { BUILTIN_PORTALS, findPortal, siteDomain, type PortalEntry } from '@/lib/config/portals';

const entry = (name: string): PortalEntry => ({ card: `.${name}`, title: 'h3', company: 'p' });

const config: Record<string, PortalEntry> = {
  'pracuj.pl': entry('pracuj'),
  'it.pracuj.pl': entry('it-pracuj'),
  'justjoin.it': entry('justjoin'),
  'example.co.uk': entry('example'),
};

describe('findPortal', () => {
  it.each([
    ['pracuj.pl', 'pracuj'],
    ['www.pracuj.pl', 'pracuj'],
    ['it.pracuj.pl', 'it-pracuj'],
    ['a.it.pracuj.pl', 'it-pracuj'],
    ['justjoin.it', 'justjoin'],
    ['www.justjoin.it', 'justjoin'],
    ['JustJoin.IT', 'justjoin'],
    ['justjoin.it.', 'justjoin'],
    ['jobs.example.co.uk', 'example'],
  ])('%s uses the entry of %s', (host, card) => {
    expect(findPortal(config, host)?.card).toBe(`.${card}`);
  });

  it('prefers the longest key whatever the order of entries', () => {
    const reversed = Object.fromEntries(Object.entries(config).reverse());
    expect(findPortal(reversed, 'it.pracuj.pl')?.card).toBe('.it-pracuj');
    expect(findPortal(reversed, 'www.pracuj.pl')?.card).toBe('.pracuj');
  });

  it.each([
    ['a domain that only ends with the same letters', 'notjustjoin.it'],
    ['a domain that only ends with the same letters, before a dot', 'mypracuj.pl'],
    ['a parent domain', 'co.uk'],
    ['a domain that contains the key', 'pracuj.pl.evil.com'],
    ['another top-level domain', 'justjoin.com'],
    ['an empty host', ''],
  ])('finds nothing for %s', (_, host) => {
    expect(findPortal(config, host)).toBeNull();
  });

  it('uses the built-in entry on both pracuj.pl lists', () => {
    expect(findPortal(BUILTIN_PORTALS, 'it.pracuj.pl')).toBe(BUILTIN_PORTALS['pracuj.pl']);
    expect(findPortal(BUILTIN_PORTALS, 'www.pracuj.pl')).toBe(BUILTIN_PORTALS['pracuj.pl']);
  });

  it.each(['pl.indeed.com', 'www.indeed.com', 'uk.indeed.com'])('uses one built-in entry on %s', (host) => {
    expect(findPortal(BUILTIN_PORTALS, host)).toBe(BUILTIN_PORTALS['indeed.com']);
  });
});

describe('siteDomain', () => {
  it.each([
    ['the key of the entry that covers the host', 'www.pracuj.pl', 'pracuj.pl'],
    ['the longest key', 'a.it.pracuj.pl', 'it.pracuj.pl'],
    ['the key whatever the case of the host', 'JOBS.Example.co.uk.', 'example.co.uk'],
    ['a new host without "www."', 'www.nofluffjobs.com', 'nofluffjobs.com'],
    ['a new host, whole', 'pl.indeed.com', 'pl.indeed.com'],
    ['a new host in lower case', 'Bulldogjob.PL', 'bulldogjob.pl'],
    ['"www" only at the start', 'jobs.www.example.com', 'jobs.www.example.com'],
  ])('%s', (_, host, domain) => {
    expect(siteDomain(config, host)).toBe(domain);
  });
});
