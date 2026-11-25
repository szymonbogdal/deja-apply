import { onUnmounted, ref } from 'vue';
import { listAliases } from '@/lib/db/aliases';
import { listApplications } from '@/lib/db/applications';
import { DejaApplyDb } from '@/lib/db/schema';
import type { Application, CompanyAlias } from '@/lib/matching/types';
import type { Settings } from '@/lib/settings/settings';
import { bumpDataVersion, loadSettings, watchStorage } from '@/platform/storage';

export const db = new DejaApplyDb({ onChange: bumpDataVersion });

/** Kept up to date with changes made anywhere: in this page, by content scripts or in another tab. */
export function useStoredData() {
  const applications = ref<Application[]>([]);
  const aliases = ref<CompanyAlias[]>([]);
  const settings = ref<Settings | null>(null);

  const loadData = async () => {
    [applications.value, aliases.value] = await Promise.all([listApplications(db), listAliases(db)]);
  };
  const reloadSettings = async () => {
    settings.value = await loadSettings();
  };

  onUnmounted(watchStorage({ onDataChange: () => void loadData(), onSettingsChange: () => void reloadSettings() }));
  void loadData();
  void reloadSettings();
  return { applications, aliases, settings };
}
