import { CompanyResolver } from './aliases';
import { normalizeCompany, normalizeTitle, titleTokens } from './normalize';
import { jaccard, seniorityConflict } from './similarity';
import type {
  Application,
  AppSummary,
  CompanyAlias,
  MatchLevel,
  MatchResult,
  MatchThresholds,
  OfferData,
} from './types';
import { cleanUrl, urlKey } from './url';

export const DEFAULT_THRESHOLDS: MatchThresholds = { high: 0.8, low: 0.6 };

const MIN_PREFIX_LENGTH = 3;

function companyPrefixMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
  return shorter.length >= MIN_PREFIX_LENGTH && longer.startsWith(shorter + ' ');
}

function summarize(app: Application): AppSummary {
  const { id, company, title, status, appliedAt } = app;
  // Backups are imported as they are: only an http(s) address may become a link on the page.
  const url = app.urls.find((u) => cleanUrl(u));
  return { id, company, title, status, appliedAt, ...(url && { url }) };
}

type TitleLevel = Exclude<MatchLevel, 'not-interested'>;

const LEVEL_RANK: Record<TitleLevel, number> = { 'same-offer': 3, 'likely-same': 2, 'same-company': 1 };

const byDateDesc = (a: Application, b: Application) =>
  b.appliedAt.localeCompare(a.appliedAt) || b.updatedAt.localeCompare(a.updatedAt);

interface Records {
  byRoot: Map<string, Application[]>;
  byUrl: Map<string, Application>;
}

interface Found {
  app: Application;
  level: TitleLevel;
  similarity: number;
  viaUrl: boolean;
}

/** Indexes applications once, so a whole list of offers can be matched cheaply. */
export class Matcher {
  private applied: Records = { byRoot: new Map(), byUrl: new Map() };
  private notInterested: Records = { byRoot: new Map(), byUrl: new Map() };
  /** Company keys of applications and aliases with their alias roots, for prefix matching. */
  private companyKeys = new Map<string, string>();
  private resolver: CompanyResolver;

  constructor(
    apps: Application[],
    aliases: CompanyAlias[],
    private thresholds: MatchThresholds = DEFAULT_THRESHOLDS,
  ) {
    this.resolver = new CompanyResolver(aliases);
    for (const a of aliases) {
      for (const key of [a.aliasKey, a.canonicalKey]) if (key) this.companyKeys.set(key, this.resolver.root(key));
    }
    for (const app of [...apps].sort(byDateDesc)) {
      const records = app.status === 'not-interested' ? this.notInterested : this.applied;
      const root = this.resolver.root(app.companyKey);
      this.companyKeys.set(app.companyKey, root);
      const group = records.byRoot.get(root);
      if (group) group.push(app);
      else records.byRoot.set(root, [app]);
      for (const u of app.urls) {
        const key = urlKey(u);
        if (key && !records.byUrl.has(key)) records.byUrl.set(key, app);
      }
    }
  }

  private companyRoots(companyKey: string): Set<string> {
    const roots = new Set([this.resolver.root(companyKey)]);
    for (const [key, root] of this.companyKeys) if (companyPrefixMatch(key, companyKey)) roots.add(root);
    return roots;
  }

  private sameCompany(a: string, b: string): boolean {
    if (companyPrefixMatch(a, b) || this.resolver.same(a, b)) return true;
    const rootsA = this.companyRoots(a);
    for (const root of this.companyRoots(b)) if (rootsA.has(root)) return true;
    return false;
  }

  /** Records of the company, through aliases and name prefixes, newest first. */
  private companyApps(records: Records, companyKey: string): Application[] {
    return [...this.companyRoots(companyKey)].flatMap((r) => records.byRoot.get(r) ?? []).sort(byDateDesc);
  }

  private levelFor(similarity: number, seniorityDiffers: boolean): TitleLevel {
    if (similarity >= this.thresholds.high && !seniorityDiffers) return 'same-offer';
    if (similarity >= this.thresholds.low) return 'likely-same';
    return 'same-company';
  }

  private bestForCompany(records: Records, companyKey: string, titleKey: string): Found | null {
    if (!companyKey) return null;
    const offerTokens = titleTokens(titleKey);
    let best: Found | null = null;
    for (const app of this.companyApps(records, companyKey)) {
      const appTokens = titleTokens(app.titleKey);
      const similarity = titleKey === app.titleKey ? 1 : jaccard(offerTokens, appTokens);
      const level = this.levelFor(similarity, seniorityConflict(offerTokens, appTokens));
      if (
        !best ||
        LEVEL_RANK[level] > LEVEL_RANK[best.level] ||
        (level === best.level && similarity > best.similarity)
      ) {
        best = { app, level, similarity, viaUrl: false };
      }
    }
    return best;
  }

  private find(records: Records, companyKey: string, titleKey: string, offerUrlKey: string | null): Found | null {
    // A known URL is the same offer (e.g. revisiting the page), but only if the company agrees: when the
    // page names a different company, the address is shared by many offers, like a list.
    const byUrl = offerUrlKey ? records.byUrl.get(offerUrlKey) : undefined;
    if (byUrl && (!companyKey || this.sameCompany(companyKey, byUrl.companyKey))) {
      const similarity = titleKey ? jaccard(titleTokens(titleKey), titleTokens(byUrl.titleKey)) : 1;
      return { app: byUrl, level: 'same-offer', similarity, viaUrl: true };
    }
    return this.bestForCompany(records, companyKey, titleKey);
  }

  match(offer: OfferData): MatchResult | null {
    const companyKey = normalizeCompany(offer.company);
    const titleKey = normalizeTitle(offer.title);
    const offerUrlKey = offer.url ? urlKey(offer.url) : null;
    const result = ({ app, similarity, viaUrl }: Found, level: MatchLevel): MatchResult => ({
      level,
      best: summarize(app),
      similarity,
      viaUrl,
      companyApps: this.companyApps(this.applied, viaUrl ? app.companyKey : companyKey).map(summarize),
    });

    const applied = this.find(this.applied, companyKey, titleKey, offerUrlKey);
    if (applied?.level === 'same-offer') return result(applied, applied.level);
    // Marking an offer as not interested hides it from view, so it never matches less than the same offer.
    const notInterested = this.find(this.notInterested, companyKey, titleKey, offerUrlKey);
    if (notInterested?.level === 'same-offer') return result(notInterested, 'not-interested');
    return applied && result(applied, applied.level);
  }
}
