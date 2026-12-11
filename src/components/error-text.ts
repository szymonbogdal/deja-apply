import { DataError } from '@/lib/db/errors';
import { t, type MessageKey } from '@/platform/i18n';

const DATA_ERRORS: Record<DataError['problem'], MessageKey> = {
  'no-letters': 'errorNoLetters',
  'no-company-names': 'errorNoCompanyNames',
  'not-found': 'errorNotFound',
};

export function errorText(error: unknown): string {
  if (error instanceof DataError) return t(DATA_ERRORS[error.problem]);
  return error instanceof Error ? error.message : String(error);
}
