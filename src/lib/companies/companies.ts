import { CompanyResolver } from '../matching/aliases';
import { formatAppliedDate } from '../matching/describe';
import { fold } from '../matching/normalize';
import { companyPrefixMatch } from '../matching/similarity';
import type { Application, CompanyAlias } from '../matching/types';

export interface CompanyName {
  key: string;
  name: string;
}

export interface Company {
  key: string;
  name: string;
  names: CompanyName[];
  apps: Application[];
}

export function groupCompanies(apps: Application[], aliases: CompanyAlias[]): Company[] {
  const resolver = new CompanyResolver(aliases);
  const nameOf = new Map<string, string>();
  for (const app of apps) if (!nameOf.has(app.companyKey)) nameOf.set(app.companyKey, app.company);
  for (const a of aliases) {
    if (a.aliasName && !nameOf.has(a.aliasKey)) nameOf.set(a.aliasKey, a.aliasName);
    if (a.canonicalName && !nameOf.has(a.canonicalKey)) nameOf.set(a.canonicalKey, a.canonicalName);
  }
  const groups = new Map<string, Company>();
  const addName = (company: Company, key: string) => {
    if (!company.names.some((n) => n.key === key)) company.names.push({ key, name: nameOf.get(key) ?? key });
  };
  for (const app of apps) {
    const root = resolver.root(app.companyKey);
    let company = groups.get(root);
    if (!company) {
      company = { key: root, name: nameOf.get(root) ?? app.company, names: [], apps: [] };
      groups.set(root, company);
    }
    addName(company, app.companyKey);
    company.apps.push(app);
  }
  for (const a of aliases) {
    for (const key of [a.aliasKey, a.canonicalKey]) {
      const company = groups.get(resolver.root(key));
      if (company) addName(company, key);
    }
  }
  for (const company of groups.values()) {
    company.names.sort(
      (a, b) => Number(b.key === company.key) - Number(a.key === company.key) || a.name.localeCompare(b.name),
    );
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function indexCompanies(companies: Company[]): Map<string, Company> {
  return new Map(companies.flatMap((company) => company.names.map((n) => [n.key, company] as const)));
}

export const areSimilar = (a: Company, b: Company) =>
  a.names.some((x) => b.names.some((y) => companyPrefixMatch(x.key, y.key)));

export const namePair = (a: string, b: string) => [a, b].sort().join('\u0001');

const markedDifferent = (a: Company, b: Company, different: Set<string>) =>
  a.names.some((x) => b.names.some((y) => different.has(namePair(x.key, y.key))));

export function similarPairs(companies: Company[], different: Set<string>): [Company, Company][] {
  const pairs: [Company, Company][] = [];
  companies.forEach((a, i) => {
    for (const b of companies.slice(i + 1)) {
      if (areSimilar(a, b) && !markedDifferent(a, b, different))
        pairs.push(b.apps.length > a.apps.length ? [b, a] : [a, b]);
    }
  });
  return pairs;
}

export function searchApplications(apps: Application[], index: Map<string, Company>, query: string): Application[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return apps;
  return apps.filter((app) => {
    const names = index.get(app.companyKey)?.names.map((n) => n.name) ?? [];
    const text = fold([app.company, ...names, app.title, app.notes, app.salary, ...app.urls].join(' '));
    return words.every((word) => text.includes(word));
  });
}

export function describeCompany(company: Company): string {
  const count = company.apps.length;
  return `${count} application${count === 1 ? '' : 's'} · last ${formatAppliedDate(company.apps[0]!.appliedAt)}`;
}
