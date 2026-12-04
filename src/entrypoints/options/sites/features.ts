import { listSelectors, type PortalEntry } from '@/lib/config/portals';

interface PortalFeatures {
  lists: boolean;
  pages: boolean;
  marker: boolean | null;
}

export function portalFeatures(entry: PortalEntry): PortalFeatures {
  const list = listSelectors(entry);
  return { lists: !!list, pages: !!entry.offer, marker: list ? !!list.applied : null };
}
