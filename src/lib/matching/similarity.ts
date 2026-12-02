export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let common = 0;
  for (const t of a) if (b.has(t)) common++;
  return common / (a.size + b.size - common);
}

const SENIORITY_GROUPS: Record<string, string[]> = {
  intern: [
    'intern',
    'internship',
    'trainee',
    'stazysta',
    'stazystka',
    'praktykant',
    'praktykantka',
    'staz',
    'praktyki',
  ],
  junior: ['junior', 'jr', 'mlodszy', 'mlodsza'],
  mid: ['mid', 'regular', 'middle', 'medior', 'intermediate'],
  senior: ['senior', 'sr', 'starszy', 'starsza', 'expert', 'ekspert'],
  lead: ['lead', 'principal', 'staff', 'head'],
};

const SENIORITY = new Map<string, string>(
  Object.entries(SENIORITY_GROUPS).flatMap(([level, words]) => words.map((w) => [w, level] as const)),
);

function seniorityLevels(tokens: Set<string>): Set<string> {
  const levels = new Set<string>();
  for (const t of tokens) {
    const level = SENIORITY.get(t);
    if (level) levels.add(level);
  }
  return levels;
}

/**
 * Both titles name a level and share none ("Mid" vs "Senior"). Such titles are different offers
 * of the same company, however similar the rest is.
 */
export function seniorityConflict(a: Set<string>, b: Set<string>): boolean {
  const la = seniorityLevels(a);
  const lb = seniorityLevels(b);
  if (la.size === 0 || lb.size === 0) return false;
  for (const l of la) if (lb.has(l)) return false;
  return true;
}

const MIN_PREFIX_LENGTH = 3;

export function companyPrefixMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
  return shorter.length >= MIN_PREFIX_LENGTH && longer.startsWith(shorter + ' ');
}
