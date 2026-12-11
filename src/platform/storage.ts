import { browser } from 'wxt/browser';
import type { LocalPortals } from '@/lib/config/layers';
import { parseLocalPortals } from '@/lib/config/validate';
import { EMPTY_HISTORY, type ListHistory } from '@/lib/health/history';

/** Content scripts cannot see the extension's IndexedDB, but they can watch this key change after writes. */
const DATA_VERSION_KEY = 'dataVersion';
const COLLAPSED_DOCKS_KEY = 'collapsedDocks';
const PORTALS_KEY = 'portals';
const DISMISSED_MARKERS_KEY = 'dismissedMarkers';
const DIFFERENT_COMPANIES_KEY = 'differentCompanies';
const LAST_EXPORT_KEY = 'lastExport';
const SORT_ORDERS_KEY = 'sortOrders';
const LIST_HEALTH_KEY = 'listHealth';

const stored = async (key: string): Promise<unknown> => (await browser.storage.local.get(key))[key];

async function storedRecord<T>(key: string): Promise<Record<string, T>> {
  const value = await stored(key);
  return value && typeof value === 'object' ? (value as Record<string, T>) : {};
}

export async function loadLocalPortals(): Promise<LocalPortals> {
  const portals = await stored(PORTALS_KEY);
  return portals === undefined ? {} : parseLocalPortals(portals, () => true).portals;
}

export async function saveLocalPortals(portals: LocalPortals): Promise<void> {
  await browser.storage.local.set({ [PORTALS_KEY]: portals });
}

export async function bumpDataVersion(): Promise<void> {
  // A new random value every time: setting the same value again would not fire `onChanged`.
  await browser.storage.local.set({ [DATA_VERSION_KEY]: crypto.randomUUID() });
}

const collapsedDocks = () => storedRecord<boolean>(COLLAPSED_DOCKS_KEY);

export async function isDockCollapsed(hostname: string): Promise<boolean> {
  return (await collapsedDocks())[hostname] === true;
}

export async function setDockCollapsed(hostname: string, collapsed: boolean): Promise<void> {
  const docks = await collapsedDocks();
  if (collapsed) docks[hostname] = true;
  else delete docks[hostname];
  await browser.storage.local.set({ [COLLAPSED_DOCKS_KEY]: docks });
}

const dismissedMarkers = () => storedRecord<string[]>(DISMISSED_MARKERS_KEY);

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

export async function loadDifferentCompanies(): Promise<Set<string>> {
  const pairs = await stored(DIFFERENT_COMPANIES_KEY);
  return new Set(Array.isArray(pairs) ? (pairs as string[]) : []);
}

export async function markDifferentCompanies(pair: string): Promise<void> {
  const pairs = await loadDifferentCompanies();
  await browser.storage.local.set({ [DIFFERENT_COMPANIES_KEY]: [...pairs.add(pair)] });
}

export async function loadLastExport(): Promise<string | null> {
  const exportedAt = await stored(LAST_EXPORT_KEY);
  return typeof exportedAt === 'string' ? exportedAt : null;
}

export async function saveLastExport(exportedAt: string): Promise<void> {
  await browser.storage.local.set({ [LAST_EXPORT_KEY]: exportedAt });
}

const sortOrders = () => storedRecord<string>(SORT_ORDERS_KEY);

export async function loadSortOrder(list: string): Promise<string | undefined> {
  return (await sortOrders())[list];
}

export async function saveSortOrder(list: string, order: string): Promise<void> {
  await browser.storage.local.set({ [SORT_ORDERS_KEY]: { ...(await sortOrders()), [list]: order } });
}

const listHealth = () => storedRecord<ListHistory>(LIST_HEALTH_KEY);

export async function loadListHistory(domain: string): Promise<ListHistory> {
  const history = (await listHealth())[domain];
  return Array.isArray(history?.failedPages) ? history : EMPTY_HISTORY;
}

export async function saveListHistory(domain: string, history: ListHistory): Promise<void> {
  await browser.storage.local.set({ [LIST_HEALTH_KEY]: { ...(await listHealth()), [domain]: history } });
}

interface StorageListeners {
  onDataChange?: () => void;
  onPortalsChange?: () => void;
}

export function watchStorage({ onDataChange, onPortalsChange }: StorageListeners): () => void {
  const listener = (changes: Record<string, unknown>, area: string) => {
    if (area !== 'local') return;
    if (DATA_VERSION_KEY in changes) onDataChange?.();
    if (PORTALS_KEY in changes) onPortalsChange?.();
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
