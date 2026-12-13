import { siteDomain } from '@/lib/config/portals';
import type { Application } from '@/lib/matching/types';
import { cleanUrl } from '@/lib/matching/url';

export const offerLinks = (app: Application) => app.urls.filter((url) => cleanUrl(url));

export const parseLinks = (text: string) => text.split(/\s+/).filter(Boolean);

export function siteOf(app: Application): string {
  const [url] = offerLinks(app);
  return url ? siteDomain({}, new URL(url).hostname) : '';
}
