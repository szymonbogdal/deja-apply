import { statusLabel } from '@/components/match-text';
import { deleteApplication, restoreApplications, setStatus } from '@/lib/db/applications';
import type { Application, Status } from '@/lib/matching/types';
import { t, tn } from '@/platform/i18n';
import { db } from '../data';
import type { Change } from '../toast';

export async function changeStatus(apps: Application[], status: Status): Promise<Change> {
  await setStatus(
    db,
    apps.map((app) => app.id),
    status,
  );
  const text =
    apps.length === 1
      ? `${apps[0]!.company}: ${statusLabel(status)}`
      : tn('statusChanged', apps.length, statusLabel(status));
  return { text, undo: () => restoreApplications(db, apps) };
}

export async function removeApplication(app: Application): Promise<Change> {
  await deleteApplication(db, app.id);
  return { text: t('applicationDeleted', app.company, app.title), undo: () => restoreApplications(db, [app]) };
}
