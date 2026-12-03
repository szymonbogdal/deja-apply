import { browser, type WxtI18n } from 'wxt/browser';
import type { CalendarDate } from '@/lib/dates';

export type MessageKey = Exclude<Parameters<WxtI18n['getMessage']>[0], `@@${string}`>;
export type PluralKey = MessageKey extends infer K ? (K extends `${infer Base}_other` ? Base : never) : never;
type Substitution = string | number;

export function t(key: MessageKey, ...substitutions: Substitution[]): string {
  return browser.i18n.getMessage(key, substitutions.map(String));
}

const locale = t('language');
const plurals = new Intl.PluralRules(locale);

export function tn(key: PluralKey, count: number, ...substitutions: Substitution[]): string {
  return t(`${key}_${plurals.select(count)}` as MessageKey, count, ...substitutions);
}

export function formatDate(date: CalendarDate, now = new Date()): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: year === now.getFullYear() ? undefined : 'numeric',
  });
}

export const formatMonth = (year: number, month: number) =>
  new Date(year, month - 1, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });

export const formatDay = (isoTime: string) => new Date(isoTime).toLocaleDateString(locale);
