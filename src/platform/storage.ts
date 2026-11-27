import { browser } from 'wxt/browser';
import type { LocalPortals } from '@/lib/config/layers';
import { parseLocalPortals } from '@/lib/config/validate';
import { sanitizeSettings, type Settings } from '@/lib/settings/settings';

const SETTINGS_KEY = 'settings';
/** Content scripts cannot see the extension's IndexedDB, but they can watch this key change after writes. */
const DATA_VERSION_KEY = 'dataVersion';
const COLLAPSED_PILLS_KEY = 'collapsedPills';
const PORTALS_KEY = 'portals';
const DISMISSED_MARKERS_KEY = 'dismissedMarkers';

export async function loadSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get(SETTINGS_KEY);
  return sanitizeSettings(stored[SETTINGS_KEY]);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ [SETTINGS_KEY]: sanitizeSettings(settings) });
}

export async function loadLocalPortals(): Promise<LocalPortals> {
  const stored = (await browser.storage.local.get(PORTALS_KEY))[PORTALS_KEY];
  // Selectors were checked before saving, and the service worker has no DOM to check them again.
  return stored === undefined ? {} : parseLocalPortals(stored, () => true).portals;
}

export async function saveLocalPortals(portals: LocalPortals): Promise<void> {
  await browser.storage.local.set({ [PORTALS_KEY]: portals });
}

export async function bumpDataVersion(): Promise<void> {
  // A new random value every time: setting the same value again would not fire `onChanged`.
  await browser.storage.local.set({ [DATA_VERSION_KEY]: crypto.randomUUID() });
}

async function collapsedPills(): Promise<Record<string, boolean>> {
  const stored = (await browser.storage.local.get(COLLAPSED_PILLS_KEY))[COLLAPSED_PILLS_KEY];
  return stored && typeof stored === 'object' ? (stored as Record<string, boolean>) : {};
}

export async function isPillCollapsed(hostname: string): Promise<boolean> {
  return (await collapsedPills())[hostname] === true;
}

export async function setPillCollapsed(hostname: string, collapsed: boolean): Promise<void> {
  const pills = await collapsedPills();
  if (collapsed) pills[hostname] = true;
  else delete pills[hostname];
  await browser.storage.local.set({ [COLLAPSED_PILLS_KEY]: pills });
}

async function dismissedMarkers(): Promise<Record<string, string[]>> {
  const stored = (await browser.storage.local.get(DISMISSED_MARKERS_KEY))[DISMISSED_MARKERS_KEY];
  return stored && typeof stored === 'object' ? (stored as Record<string, string[]>) : {};
}

export async function isMarkerDismissed(domain: string, selector: string): Promise<boolean> {
  return (await dismissedMarkers())[domain]?.includes(selector) ?? false;
}

export async function dismissMarker(domain: string, selector: string): Promise<void> {
  const markers = await dismissedMarkers();
  markers[domain] = [...new Set([...(markers[domain] ?? []), selector])];
  await browser.storage.local.set({ [DISMISSED_MARKERS_KEY]: markers });
}

export async function clearDismissedMarkers(domain: string): Promise<void> {
  const markers = await dismissedMarkers();
  if (!(domain in markers)) return;
  delete markers[domain];
  await browser.storage.local.set({ [DISMISSED_MARKERS_KEY]: markers });
}

interface StorageListeners {
  onSettingsChange?: () => void;
  onDataChange?: () => void;
  onPortalsChange?: () => void;
}

export function watchStorage({ onSettingsChange, onDataChange, onPortalsChange }: StorageListeners): () => void {
  const listener = (changes: Record<string, unknown>, area: string) => {
    if (area !== 'local') return;
    if (SETTINGS_KEY in changes) onSettingsChange?.();
    if (DATA_VERSION_KEY in changes) onDataChange?.();
    if (PORTALS_KEY in changes) onPortalsChange?.();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
