import type { Company } from '@/lib/companies/companies';
import { formatDate, tn } from '@/platform/i18n';

export const describeCompany = (company: Company) =>
  tn('companySummary', company.apps.length, formatDate(company.apps[0]!.appliedAt));

export const otherNames = (company: Company) =>
  company.names
    .slice(1)
    .map((n) => n.name)
    .join(', ');
