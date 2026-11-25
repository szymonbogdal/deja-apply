import Dexie, { type EntityTable } from 'dexie';
import type { Application, CompanyAlias } from '../matching/types';

interface DbOptions {
  name?: string;
  onChange?: () => void | Promise<void>;
}

/**
 * Open it only in extension pages (background, popup, options). In a content script the same code
 * would silently open a separate, empty database of the portal's site; content scripts ask the
 * background instead.
 */
export class DejaApplyDb extends Dexie {
  applications!: EntityTable<Application, 'id'>;
  companyAliases!: EntityTable<CompanyAlias, 'aliasKey'>;
  private onChange: () => void | Promise<void>;

  constructor({ name = 'deja-apply', onChange = () => {} }: DbOptions = {}) {
    super(name);
    this.onChange = onChange;
    this.version(1).stores({
      applications: 'id, companyKey',
      companyAliases: 'aliasKey',
    });
  }

  async changed(): Promise<void> {
    await this.onChange();
  }
}
