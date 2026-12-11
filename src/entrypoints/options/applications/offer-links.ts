import { siteDomain } from '@/lib/config/portals';
import type { Application } from '@/lib/matching/types';

export const offerLinks = (app: Application) => app.urls.filter((url) => /^https?:/.test(url));

export const parseLinks = (text: string) => text.split(/\s+/).filter(Boolean);

export function siteOf(app: Application): string {
  for (const url of offerLinks(app)) {
    try {
      return siteDomain({}, new URL(url).hostname);
    } catch {
      // Backups are imported as they are, so an address may not parse.
    }
  }
  return '';
}
