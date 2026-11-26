// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { groupLinks } from '@/lib/detect/links';

const base = 'https://jobs.example.com/search?q=php';

function patterns(hrefs: string[]): string[][] {
  document.body.innerHTML = hrefs.map((href) => `<a href="${href}">link</a>`).join('');
  return groupLinks(document, base).map((group) => group.links.map((link) => link.getAttribute('href')!));
}

describe('groupLinks', () => {
  it.each([
    [
      'slugs under a shared path, as on justjoin.it',
      ['/job-offer/sii-php-developer-wroclaw', '/job-offer/antal-tech-lead-warszawa', '/job-offer/rublon-php-laravel'],
    ],
    [
      'an id and a slug, as on solid.jobs and aplikuj.pl',
      ['/offer/34187/verita-hr-power-bi-specialist', '/offer/37290/pekao-analityk', '/offer/37291/pekao-delivery'],
    ],
    [
      'slugs with an id after a comma, as on pracuj.pl',
      ['/praca/php-developer-warszawa,oferta,1005211808', '/praca/c%2b%2b-developer-krakow,oferta,1005218760'],
    ],
    [
      'a slug with a trailing id, as on startup.jobs',
      ['/senior-software-engineer-fonzi-8724966', '/technical-consultant-java-highradius-10854622'],
    ],
    [
      'the same path told apart by the query, as on indeed',
      ['/rc/clk?jk=c43dad4a&bb=x1', '/rc/clk?jk=acc3add9&bb=x2', '/rc/clk?jk=b86db6a0&bb=x3'],
    ],
    [
      'offers of other employers with the same title',
      [
        '/companies/column-software/jobs/senior-software-engineer',
        '/companies/posit-software/jobs/senior-software-engineer',
        '/companies/emergent/jobs/senior-software-engineer',
        '/companies/red-canyon/jobs/principal-systems-engineer',
        '/companies/kepler/jobs/software-chief-engineer',
      ],
    ],
    [
      'links that differ in tracking parameters only',
      ['/job-offer/a?utm_source=list', '/job-offer/b?utm_campaign=x', '/job-offer/c?searchId=123&s=9'],
    ],
  ])('keeps in one group: %s', (_, hrefs) => {
    expect(patterns(hrefs)).toEqual([hrefs]);
  });

  it.each([
    [
      'offers and employer profiles',
      ['/oferta/1001/php-developer', '/oferta/1002/tester'],
      ['/pracodawca/17/acme', '/pracodawca/18/beta'],
    ],
    [
      'offers with an id and plain pages of the same depth',
      ['/php-developer-acme-1234567', '/tester-beta-7654321'],
      ['/remote-jobs', '/part-time-jobs'],
    ],
    [
      'offers and pages of other depths',
      ['/pl/job/php-developer-acme', '/pl/job/tester-beta'],
      ['/pl/pricing', '/pl/companies'],
    ],
    [
      'offers and the same path with other query keys',
      ['/rc/clk?jk=1', '/rc/clk?jk=2'],
      ['/rc/clk?from=serp', '/rc/clk?from=more'],
    ],
    [
      'offers and links to other hosts',
      ['/job/php-developer', '/job/tester'],
      ['https://other.example.org/job/a', 'https://other.example.org/job/b'],
    ],
  ])('tells apart %s', (_, offers, others) => {
    expect(patterns([...offers, ...others])).toEqual([offers, others]);
  });

  it('counts an offer linked twice once', () => {
    document.body.innerHTML = '<a href="/job-offer/a"></a><a href="/job-offer/a">A</a><a href="/job-offer/b">B</a>';
    const [group] = groupLinks(document, base);
    expect(group!.links).toHaveLength(3);
    expect(group!.offers.size).toBe(2);
  });

  it('skips links to the page itself and links that are not web pages', () => {
    expect(patterns(['/search?q=php', '#top', 'javascript:void(0)', 'mailto:hr@example.com', '/job-offer/a'])).toEqual([
      ['/job-offer/a'],
    ]);
  });
});
