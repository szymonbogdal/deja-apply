import { onUnmounted, ref, watch } from 'vue';
import { hasAllSitesAccess, hasHostAccess, watchHostAccess } from '@/platform/permissions';

export function useSiteAccess(domains: () => string[]) {
  const allSites = ref(false);
  const access = ref<Record<string, boolean>>({});

  async function refresh() {
    const list = domains();
    const [all, granted] = await Promise.all([hasAllSitesAccess(), Promise.all(list.map(hasHostAccess))]);
    allSites.value = all;
    access.value = Object.fromEntries(list.map((domain, i) => [domain, granted[i]!]));
  }

  watch(domains, () => void refresh(), { immediate: true });
  onUnmounted(watchHostAccess(() => void refresh()));
  return { allSites, access };
}
