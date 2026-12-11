import { describe, expect, it } from 'vitest';
import {
  addPortalDomain,
  keepLocalEntry,
  listPortals,
  mergePortals,
  planPortalImport,
  setLocalEntry,
  type LocalPortals,
} from '@/lib/config/layers';
import { findPortal, listSelectors, type PortalConfig, type PortalEntry } from '@/lib/config/portals';

const entry = (name: string, extra: Partial<PortalEntry> = {}): PortalEntry => ({
  card: `.${name}`,
  title: 'h3',
  company: 'p',
  ...extra,
});

const builtin: PortalConfig = {
  'pracuj.pl': entry('pracuj', { link: 'a.offer' }),
  'justjoin.it': entry('justjoin', { offer: { title: 'h1', company: 'h2', apply: 'a.apply' } }),
};

/** The same sites after an extension update that changed pracuj.pl. */
const updatedBuiltin: PortalConfig = { ...builtin, 'pracuj.pl': entry('pracuj-v2', { link: 'a.offer' }) };

const overridden = (domain: string, value: PortalEntry | { disabled: true }) =>
  setLocalEntry(builtin, {}, domain, value);

describe('mergePortals', () => {
  it('returns the built-in config without local entries', () => {
    expect(mergePortals(builtin, {})).toEqual(builtin);
  });

  it('replaces a built-in entry as a whole instead of merging fields', () => {
    const merged = mergePortals(builtin, { 'justjoin.it': entry('mine') });
    expect(merged['justjoin.it']).toEqual(entry('mine'));
    expect(merged['justjoin.it']).not.toHaveProperty('offer');
  });

  it('leaves out basedOn', () => {
    const merged = mergePortals(builtin, overridden('pracuj.pl', entry('mine')));
    expect(merged['pracuj.pl']).toEqual(entry('mine'));
  });

  it('removes a disabled built-in site, its subdomains included', () => {
    const merged = mergePortals(builtin, overridden('pracuj.pl', { disabled: true }));
    expect(merged).not.toHaveProperty('pracuj.pl');
    expect(findPortal(merged, 'it.pracuj.pl')).toBeNull();
    expect(findPortal(merged, 'justjoin.it')).toEqual(builtin['justjoin.it']);
  });

  it('adds custom sites', () => {
    const merged = mergePortals(builtin, { 'nofluffjobs.com': entry('nfj') });
    expect(findPortal(merged, 'nofluffjobs.com')).toEqual(entry('nfj'));
    expect(findPortal(merged, 'pracuj.pl')).toEqual(builtin['pracuj.pl']);
  });

  it('looks up the domain after merging, so a local subdomain beats the built-in parent', () => {
    const merged = mergePortals(builtin, { 'it.pracuj.pl': entry('it') });
    expect(findPortal(merged, 'it.pracuj.pl')).toEqual(entry('it'));
    expect(findPortal(merged, 'www.pracuj.pl')).toEqual(builtin['pracuj.pl']);
  });

  it('keeps the built-in subdomain entry when a local parent is added', () => {
    const merged = mergePortals({ 'it.pracuj.pl': entry('it') }, { 'pracuj.pl': entry('all') });
    expect(findPortal(merged, 'it.pracuj.pl')).toEqual(entry('it'));
    expect(findPortal(merged, 'www.pracuj.pl')).toEqual(entry('all'));
  });

  it('does not change the built-in config', () => {
    const copy = structuredClone(builtin);
    mergePortals(builtin, { 'pracuj.pl': { disabled: true }, 'justjoin.it': entry('mine') });
    expect(builtin).toEqual(copy);
  });
});

describe('listPortals', () => {
  const rows = (local: LocalPortals, base = builtin) =>
    listPortals(base, local).map(({ domain, source, outdated }) => [domain, source, outdated]);

  it('lists built-in sites', () => {
    expect(rows({})).toEqual([
      ['justjoin.it', 'built-in', false],
      ['pracuj.pl', 'built-in', false],
    ]);
  });

  it('shows the source of each site, sorted by domain', () => {
    const local = {
      ...overridden('pracuj.pl', entry('mine')),
      ...overridden('justjoin.it', { disabled: true }),
      'nofluffjobs.com': entry('nfj'),
      'it.pracuj.pl': entry('it'),
    };
    expect(rows(local)).toEqual([
      ['it.pracuj.pl', 'custom', false],
      ['justjoin.it', 'disabled', false],
      ['nofluffjobs.com', 'custom', false],
      ['pracuj.pl', 'modified', false],
    ]);
  });

  it('shows the local entry of a modified site and the built-in entry of a disabled one', () => {
    const local = { ...overridden('pracuj.pl', entry('mine')), ...overridden('justjoin.it', { disabled: true }) };
    const [justjoin, pracuj] = listPortals(builtin, local);
    expect(pracuj!.entry).toEqual(entry('mine'));
    expect(justjoin!.entry).toEqual(builtin['justjoin.it']);
  });

  it('flags modified and disabled sites whose built-in entry changed since', () => {
    const local = { ...overridden('pracuj.pl', entry('mine')), ...overridden('justjoin.it', { disabled: true }) };
    expect(rows(local, updatedBuiltin)).toEqual([
      ['justjoin.it', 'disabled', false],
      ['pracuj.pl', 'modified', true],
    ]);
  });

  it('ignores the order of fields in the built-in entry', () => {
    const local = overridden('justjoin.it', entry('mine'));
    const reordered = {
      ...builtin,
      'justjoin.it': {
        offer: { apply: 'a.apply', company: 'h2', title: 'h1' },
        company: 'p',
        title: 'h3',
        card: '.justjoin',
      },
    };
    expect(rows(local, reordered)).toContainEqual(['justjoin.it', 'modified', false]);
  });

  it.each([
    ['without basedOn, e.g. written by hand', { 'pracuj.pl': entry('mine') }],
    ['with a basedOn of another version', { 'pracuj.pl': { ...entry('mine'), basedOn: '00000000' } }],
    ['disabled without basedOn', { 'pracuj.pl': { disabled: true as const } }],
  ])('flags an override %s', (_, local) => {
    expect(rows(local)).toContainEqual(['pracuj.pl', expect.any(String), true]);
  });

  it('flags a custom site once the same domain becomes built-in', () => {
    const local = { 'nofluffjobs.com': entry('nfj') };
    expect(rows(local)).toContainEqual(['nofluffjobs.com', 'custom', false]);
    expect(rows(local, { ...builtin, 'nofluffjobs.com': entry('official') })).toContainEqual([
      'nofluffjobs.com',
      'modified',
      true,
    ]);
  });

  it('turns a modified site into a custom one once the built-in entry is gone', () => {
    const local = overridden('justjoin.it', entry('mine'));
    expect(rows(local, { 'pracuj.pl': builtin['pracuj.pl']! })).toContainEqual(['justjoin.it', 'custom', false]);
  });
});

describe('setLocalEntry and keepLocalEntry', () => {
  const outdated = (local: LocalPortals, base: PortalConfig, domain: string) =>
    listPortals(base, local).find((row) => row.domain === domain)!.outdated;

  it('remembers the built-in version when a built-in site is first overridden', () => {
    const local = setLocalEntry(builtin, {}, 'pracuj.pl', entry('mine'));
    expect(local['pracuj.pl']).toEqual({ ...entry('mine'), basedOn: expect.stringMatching(/^[0-9a-f]{8}$/) });
    expect(outdated(local, builtin, 'pracuj.pl')).toBe(false);
  });

  it('gives the same basedOn to an override and to disabling', () => {
    const edited = setLocalEntry(builtin, {}, 'pracuj.pl', entry('mine'));
    const disabled = setLocalEntry(builtin, {}, 'pracuj.pl', { disabled: true });
    expect(disabled['pracuj.pl']!.basedOn).toBe(edited['pracuj.pl']!.basedOn);
  });

  it('keeps an outdated basedOn on later edits, so the warning stays', () => {
    const local = setLocalEntry(builtin, {}, 'pracuj.pl', entry('mine'));
    const edited = setLocalEntry(updatedBuiltin, local, 'pracuj.pl', entry('mine-2'));
    expect(edited['pracuj.pl']).toEqual({ ...entry('mine-2'), basedOn: local['pracuj.pl']!.basedOn });
    expect(outdated(edited, updatedBuiltin, 'pracuj.pl')).toBe(true);
  });

  it.each([
    ['a custom site that became built-in', { 'pracuj.pl': entry('mine') }],
    ['a disabled site without basedOn', { 'pracuj.pl': { disabled: true as const } }],
  ])('keeps the warning when editing %s', (_, local) => {
    const edited = setLocalEntry(builtin, local, 'pracuj.pl', entry('mine-2'));
    expect(edited['pracuj.pl']).toEqual(entry('mine-2'));
    expect(outdated(edited, builtin, 'pracuj.pl')).toBe(true);
  });

  it('does not give custom sites a basedOn', () => {
    expect(setLocalEntry(builtin, {}, 'nofluffjobs.com', entry('nfj'))).toEqual({ 'nofluffjobs.com': entry('nfj') });
    expect(setLocalEntry(builtin, {}, 'it.pracuj.pl', entry('it'))).toEqual({ 'it.pracuj.pl': entry('it') });
  });

  it('clears the warning when the user keeps an outdated entry', () => {
    const local = setLocalEntry(builtin, {}, 'pracuj.pl', entry('mine'));
    const kept = keepLocalEntry(updatedBuiltin, local, 'pracuj.pl');
    expect(outdated(kept, updatedBuiltin, 'pracuj.pl')).toBe(false);
    expect(mergePortals(updatedBuiltin, kept)['pracuj.pl']).toEqual(entry('mine'));
  });

  it('keeps an outdated disabled site disabled', () => {
    const local = setLocalEntry(builtin, {}, 'pracuj.pl', { disabled: true });
    const kept = keepLocalEntry(updatedBuiltin, local, 'pracuj.pl');
    expect(outdated(kept, updatedBuiltin, 'pracuj.pl')).toBe(false);
    expect(mergePortals(updatedBuiltin, kept)).not.toHaveProperty('pracuj.pl');
  });

  it('does not change other entries', () => {
    const local = { 'nofluffjobs.com': entry('nfj') };
    expect(setLocalEntry(builtin, local, 'pracuj.pl', entry('mine'))['nofluffjobs.com']).toBe(local['nofluffjobs.com']);
    expect(keepLocalEntry(builtin, local, 'nofluffjobs.com')).toBe(local);
    expect(local).toEqual({ 'nofluffjobs.com': entry('nfj') });
  });
});

describe('addPortalDomain', () => {
  it('turns a disabled built-in site back on instead of leaving it without selectors', () => {
    const local = { ...overridden('pracuj.pl', { disabled: true }), 'nofluffjobs.com': entry('nfj') };
    const added = addPortalDomain(builtin, local, 'pracuj.pl');
    expect(added).toEqual({ 'nofluffjobs.com': entry('nfj') });
    expect(mergePortals(builtin, added)['pracuj.pl']).toEqual(builtin['pracuj.pl']);
  });

  it('adds an unknown site without selectors', () => {
    expect(addPortalDomain(builtin, {}, 'bulldogjob.pl')).toEqual({ 'bulldogjob.pl': {} });
  });

  it.each([
    ['a built-in site', 'justjoin.it', {}],
    ['a subdomain of a built-in site', 'it.pracuj.pl', {}],
    ['a custom site', 'nofluffjobs.com', { 'nofluffjobs.com': entry('nfj') }],
    ['an overridden built-in site', 'pracuj.pl', overridden('pracuj.pl', entry('mine'))],
  ])('leaves %s as it is', (_, domain, local: LocalPortals) => {
    expect(addPortalDomain(builtin, local, domain)).toBe(local);
  });
});

describe('planPortalImport', () => {
  const plan = (incoming: LocalPortals, local: LocalPortals = {}) =>
    planPortalImport(builtin, local, incoming).map(({ domain, kind }) => [domain, kind]);

  it('skips entries identical to the built-in ones, whatever the field order and basedOn', () => {
    const { card, title, company, link } = listSelectors(builtin['pracuj.pl']!)!;
    expect(
      plan({ 'pracuj.pl': { link, company, title, card, basedOn: 'old' }, 'justjoin.it': builtin['justjoin.it']! }),
    ).toEqual([]);
  });

  it('skips an entry for a subdomain identical to the built-in parent', () => {
    expect(plan({ 'it.pracuj.pl': builtin['pracuj.pl']! })).toEqual([]);
  });

  it('skips entries identical to the local ones', () => {
    const local = { 'nofluffjobs.com': entry('nfj'), ...overridden('pracuj.pl', { disabled: true }) };
    expect(plan({ 'nofluffjobs.com': entry('nfj'), 'pracuj.pl': { disabled: true } }, local)).toEqual([]);
  });

  it('tells new sites from overrides and replacements', () => {
    const local = { 'nofluffjobs.com': entry('nfj') };
    const incoming = {
      'rocketjobs.pl': entry('rocket'),
      'justjoin.it': entry('old-justjoin'),
      'it.pracuj.pl': entry('old-pracuj'),
      'pracuj.pl': { disabled: true as const },
      'nofluffjobs.com': entry('nfj-2'),
    };
    expect(plan(incoming, local)).toEqual([
      ['rocketjobs.pl', 'new'],
      ['justjoin.it', 'overrides-built-in'],
      ['it.pracuj.pl', 'overrides-built-in'],
      ['pracuj.pl', 'overrides-built-in'],
      ['nofluffjobs.com', 'replaces-yours'],
    ]);
  });

  it('treats a local override with other selectors as a replacement', () => {
    const local = overridden('pracuj.pl', entry('mine'));
    expect(plan({ 'pracuj.pl': builtin['pracuj.pl']! }, local)).toEqual([['pracuj.pl', 'replaces-yours']]);
  });

  it('keeps basedOn from the file, so an import of an older override shows up as outdated', () => {
    const fromOlderVersion = setLocalEntry(builtin, {}, 'pracuj.pl', entry('mine'));
    const [item] = planPortalImport(updatedBuiltin, {}, fromOlderVersion);
    expect(item!.entry).toEqual(fromOlderVersion['pracuj.pl']);
    const local = { [item!.domain]: item!.entry };
    expect(listPortals(updatedBuiltin, local).find((row) => row.domain === 'pracuj.pl')!.outdated).toBe(true);
  });
});
