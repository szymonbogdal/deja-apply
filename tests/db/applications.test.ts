import { describe, expect, it } from 'vitest';
import { addUrlToApplication, createApplication, listApplications, updateApplication } from '@/lib/db/applications';
import { useTestDb } from './test-db';

const t = useTestDb();

describe('createApplication', () => {
  it('stores keys, a clean URL and today, and notifies about the change', async () => {
    const app = await createApplication(t.db, {
      company: '  RUBLON   sp. z o.o. ',
      title: 'Programista PHP Laravel (k/m)',
      urls: [
        'https://www.pracuj.pl/praca/x,oferta,1004412345?s=abc&searchId=xyz',
        'https://pracuj.pl/praca/x,oferta,1004412345/',
        'not a url',
        'javascript:alert(1)',
      ],
    });
    expect(app).toMatchObject({
      company: 'RUBLON sp. z o.o.',
      companyKey: 'rublon',
      titleKey: 'programista php laravel',
      status: 'applied',
      source: 'manual',
      urls: ['https://www.pracuj.pl/praca/x,oferta,1004412345'],
    });
    expect(app.appliedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(await listApplications(t.db)).toEqual([app]);
    expect(t.onChange).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['empty company', '', 'PHP Developer'],
    ['blank company', '   ', 'PHP Developer'],
    ['company of symbols', '***', 'PHP Developer'],
    ['empty title', 'Rublon', ''],
    ['title of gender markers only', 'Rublon', '(k/m)'],
    ['title of symbols', 'Rublon', '– / –'],
  ])('rejects a record that would match nothing: %s', async (_, company, title) => {
    await expect(createApplication(t.db, { company, title })).rejects.toThrow();
    expect(await listApplications(t.db)).toEqual([]);
    expect(t.onChange).not.toHaveBeenCalled();
  });

  it('keeps line breaks in notes', async () => {
    const app = await createApplication(t.db, {
      company: 'Foo',
      title: 'Bar',
      notes: '  HR call\n\nTask until Friday ',
    });
    expect(app.notes).toBe('HR call\n\nTask until Friday');
  });

  it('keeps a company called only by its legal form', async () => {
    const app = await createApplication(t.db, { company: 'S.A.', title: 'Developer' });
    expect(app.companyKey).toBe('s a');
  });
});

describe('updateApplication', () => {
  it('recomputes keys when the company or title changes', async () => {
    const app = await createApplication(t.db, { company: 'Foo', title: 'Junior Developer' });
    const next = await updateApplication(t.db, app.id, { company: 'Comarch S.A.', title: 'Senior C++ Developer' });
    expect(next).toMatchObject({ companyKey: 'comarch', titleKey: 'senior cpp developer' });
    expect(await t.db.applications.get(app.id)).toEqual(next);
  });

  it('rejects a change that would leave no key, keeping the record', async () => {
    const app = await createApplication(t.db, { company: 'Foo', title: 'Bar' });
    await expect(updateApplication(t.db, app.id, { title: '(m/f/d)' })).rejects.toThrow();
    expect(await t.db.applications.get(app.id)).toEqual(app);
  });

  it('leaves out fields untouched, so URLs added in the meantime survive', async () => {
    const app = await createApplication(t.db, { company: 'Foo', title: 'Bar', urls: ['https://a.com/1'], notes: 'n' });
    await addUrlToApplication(t.db, app.id, 'https://b.com/2');
    const next = await updateApplication(t.db, app.id, { status: 'interview' });
    expect(next).toMatchObject({ urls: ['https://a.com/1', 'https://b.com/2'], notes: 'n', status: 'interview' });
  });

  it('clears notes and salary with an empty string', async () => {
    const app = await createApplication(t.db, { company: 'Foo', title: 'Bar', notes: 'n', salary: '10k' });
    const next = await updateApplication(t.db, app.id, { notes: ' ', salary: '' });
    expect(next.notes).toBeUndefined();
    expect(next.salary).toBeUndefined();
  });

  it('fails for an unknown id', async () => {
    await expect(updateApplication(t.db, 'missing', { status: 'offer' })).rejects.toThrow();
  });
});

describe('addUrlToApplication', () => {
  it.each([
    ['www and trailing slash', 'https://www.a.com/1/'],
    ['tracking parameters', 'https://a.com/1?utm_source=x&gclid=y'],
    ['fragment', 'https://a.com/1#apply'],
    ['upper case host', 'https://A.COM/1'],
  ])('does not add the same address again: %s', async (_, url) => {
    const app = await createApplication(t.db, { company: 'Foo', title: 'Bar', urls: ['https://a.com/1'] });
    expect((await addUrlToApplication(t.db, app.id, url)).urls).toEqual(['https://a.com/1']);
  });

  it('adds a different offer address', async () => {
    const app = await createApplication(t.db, { company: 'Foo', title: 'Bar', urls: ['https://a.com/1'] });
    const next = await addUrlToApplication(t.db, app.id, 'https://a.com/1?id=2');
    expect(next.urls).toEqual(['https://a.com/1', 'https://a.com/1?id=2']);
  });
});
