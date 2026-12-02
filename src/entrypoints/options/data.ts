import { computed, onUnmounted, ref, shallowRef } from 'vue';
import { groupCompanies, indexCompanies } from '@/lib/companies/companies';
import type { LocalPortals } from '@/lib/config/layers';
import { listAliases } from '@/lib/db/aliases';
import { listApplications } from '@/lib/db/applications';
import { DejaApplyDb } from '@/lib/db/schema';
import type { Application, CompanyAlias } from '@/lib/matching/types';
import { bumpDataVersion, loadLocalPortals, watchStorage } from '@/platform/storage';

export const db = new DejaApplyDb({ onChange: bumpDataVersion });

/** Kept up to date with changes made anywhere: in this page, by content scripts or in another tab. */
export function useStoredData() {
  const applications = shallowRef<Application[]>([]);
  const aliases = shallowRef<CompanyAlias[]>([]);
  const portals = shallowRef<LocalPortals>({});
  const loaded = ref(false);

  const loadData = async () => {
    [applications.value, aliases.value] = await Promise.all([listApplications(db), listAliases(db)]);
    loaded.value = true;
  };

  const reloadPortals = async () => {
    portals.value = await loadLocalPortals();
  };

  onUnmounted(
    watchStorage({
      onDataChange: () => void loadData(),
      onPortalsChange: () => void reloadPortals(),
    }),
  );
  void loadData();
  void reloadPortals();

  const companies = computed(() => groupCompanies(applications.value, aliases.value));
  const companyIndex = computed(() => indexCompanies(companies.value));
  return { applications, aliases, portals, companies, companyIndex, loaded };
}
