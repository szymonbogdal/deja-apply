import { browser } from 'wxt/browser';
import { matchPatterns } from '@/lib/config/portals';

export const requestHostAccess = (domains: string[]) =>
  browser.permissions.request({ origins: matchPatterns(domains) });

export const hasHostAccess = (domain: string) => browser.permissions.contains({ origins: matchPatterns([domain]) });

export async function revokeHostAccess(domain: string): Promise<void> {
  await browser.permissions.remove({ origins: matchPatterns([domain]) });
}

const ALL_SITES = ['*://*/*'];

export const hasAllSitesAccess = () => browser.permissions.contains({ origins: ALL_SITES });

export const requestAllSitesAccess = () => browser.permissions.request({ origins: ALL_SITES });

export async function revokeAllSitesAccess(): Promise<void> {
  await browser.permissions.remove({ origins: ALL_SITES });
}

export function watchHostAccess(onChange: () => void): () => void {
  browser.permissions.onAdded.addListener(onChange);
  browser.permissions.onRemoved.addListener(onChange);
  return () => {
    browser.permissions.onAdded.removeListener(onChange);
    browser.permissions.onRemoved.removeListener(onChange);
  };
}
