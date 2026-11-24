import { describe, expect, it } from 'vitest';
import { urlKey } from '@/lib/matching/url';

describe('urlKey', () => {
  const pracuj =
    'https://www.pracuj.pl/praca/mid-php-developer-k-m-e-commerce-saas-warszawa-zlota-61,oferta,1005176960';

  it.each([
    [`${pracuj}?s=acd09a68&searchId=MTc5NTE3ODUxMzM0Ny44ODEz`, pracuj],
    [`${pracuj}#apply`, pracuj],
    ['https://example.com/job?id=5&utm_source=x&utm_medium=y', 'https://example.com/job?id=5'],
    ['https://example.com/job?id=5&UTM_SOURCE=x', 'https://example.com/job?id=5'],
    ['https://www.linkedin.com/jobs/view/123/?trk=abc&refId=x', 'https://www.linkedin.com/jobs/view/123/'],
    ['https://example.com/job?fbclid=1&gclid=2&msclkid=3&_ga=4&_gl=5', 'https://example.com/job'],
    ['https://example.com/job?mc_cid=1&mc_eid=2&mkt_tok=3&campaign=4', 'https://example.com/job'],
    ['https://example.com/job?', 'https://example.com/job'],
  ])('ignores tracking: %s', (input, clean) => {
    expect(urlKey(input)).toBe(urlKey(clean));
  });

  it.each([
    ['https://example.com/job?jobId=5&page=2', 'example.com/job?jobid=5&page=2'],
    ['https://example.com/job?b=2&a=1', 'example.com/job?a=1&b=2'],
    ['https://careers.acme.com/#/job/123', 'careers.acme.com#/job/123'],
    ['https://acme.com/jobs#!/php', 'acme.com/jobs#!/php'],
  ])('keeps what identifies the offer: %s', (input, expected) => {
    expect(urlKey(input)).toBe(expected);
  });

  it.each([
    'javascript:alert(1)',
    'chrome://extensions',
    'mailto:jobs@example.com',
    'ftp://example.com/job',
    'not a url',
    '',
  ])('rejects %j', (input) => {
    expect(urlKey(input)).toBeNull();
  });

  it.each([
    ['http://www.Example.com/Jobs/1/', 'https://example.com/jobs/1'],
    ['https://WWW.example.com/job/', 'https://example.com/job'],
    ['https://example.com/job?b=2&a=1', 'https://example.com/job?a=1&b=2&utm_source=x'],
    ['https://example.com/job#apply', 'https://example.com/job'],
  ])('%s = %s', (a, b) => {
    expect(urlKey(a)).toBe(urlKey(b));
  });

  it.each([
    ['https://careers.acme.com/#/job/123', 'https://careers.acme.com/#/job/456'],
    ['https://example.com/job?id=1', 'https://example.com/job?id=2'],
    ['https://example.com:8080/job', 'https://example.com/job'],
    ['https://jobs.example.com/1', 'https://example.com/1'],
  ])('%s ≠ %s', (a, b) => {
    expect(urlKey(a)).not.toBe(urlKey(b));
  });

  it('resolves relative links against the page', () => {
    expect(urlKey('/job-offer/abc', 'https://justjoin.it/job-offers/all-locations/php')).toBe(
      'justjoin.it/job-offer/abc',
    );
  });

  it('rejects a relative link without a base', () => {
    expect(urlKey('/job-offer/abc')).toBeNull();
  });
});
