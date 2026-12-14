import type { ConfigError } from '@/lib/config/validate';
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

const CONFIG_ERRORS: Record<ConfigError['problem'], MessageKey> = {
  'not-object': 'configErrorNotObject',
  'unknown-field': 'configErrorUnknownField',
  required: 'configErrorRequired',
  'not-string': 'configErrorNotString',
  'closest-place': 'configErrorClosestPlace',
  'own-place': 'configErrorOwnPlace',
  'no-selector': 'configErrorNoSelector',
  'invalid-selector': 'configErrorInvalidSelector',
  'applied-words': 'configErrorAppliedWords',
  'applied-words-alone': 'configErrorAppliedWordsAlone',
  'offer-not-object': 'configErrorOfferNotObject',
  'based-on': 'configErrorBasedOn',
  disabled: 'configErrorDisabled',
  'disabled-custom': 'configErrorDisabledCustom',
  'domain-key': 'configErrorDomainKey',
  'sites-not-object': 'configErrorSitesNotObject',
};

export function configErrorText({ problem, domain, field = '', value = '' }: ConfigError): string {
  const text = t(CONFIG_ERRORS[problem], field, value);
  return domain ? `"${domain}": ${text}` : text;
}
