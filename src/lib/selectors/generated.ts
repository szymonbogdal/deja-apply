/** CSS-in-JS libraries (emotion, styled-components, styled-jsx, JSS…) and Angular state classes. */
const LIBRARY_PREFIX = /^(css|sc|jsx|svelte|astro|emotion|tss|ng)-|^(jss|makeStyles-.+-)\d+$/;
/** CSS modules: "offer-tile_VCUSe", "JobListItem_item__fYh8y", "_iconButton_o5dee_1". */
const MODULE_HASH = /_([A-Za-z\d-]{5})(_\d+)?$/;
const CAMEL_CASE = /^([a-z]+|[A-Z][a-z]{2,})([A-Z][a-z]{2,})*$/;
/** A class with no separators, as hashing libraries write them: "a4pzt2q", "luaczaj". */
const BARE = /^[a-z][a-z\d]{5,8}$/;
const FAMILY = /^(.+)-([a-z\d]{5,8})$/;
/** Enough bare classes to judge the page by, most of them hashes. */
const BARE_SAMPLE = 5;
const BARE_HASHED_SHARE = 0.6;

/** Mixes digits into letters ("1sw7q4x", "fYh8y", "mips010") or case in no camel-case way ("PKliU", "BBEAHC"). */
function looksHashed(part: string): boolean {
  if (part.length < 5) return false;
  const letters = /[a-z]/i.test(part);
  if (/\d/.test(part)) return letters && (/[a-z]\d+[a-z]/i.test(part) || /^\d/.test(part) || /\d{3}/.test(part));
  return /[A-Z]/.test(part) && !CAMEL_CASE.test(part);
}

export function isHashed(name: string): boolean {
  if (LIBRARY_PREFIX.test(name) || /^[-_]\d/.test(name)) return true;
  const hash = MODULE_HASH.exec(name)?.[1];
  if (hash && /[A-Z\d-]/.test(hash)) return true;
  if (/[A-Z]/.test(name) && name.length <= 8 && looksHashed(name.replace(/[-_]/g, ''))) return true;
  return name.split(/[-_]+/).some(looksHashed);
}

/**
 * Some hashes are plain letters ("mui-dvwobi", "luaczaj") and tell apart only by the company they keep: the other
 * classes of the same prefix, or the bare classes of the page, which are mostly hashes then.
 */
export function generatedClasses(root: ParentNode): (name: string) => boolean {
  const names = new Set([...root.querySelectorAll('[class]')].flatMap((el) => [...el.classList]));
  const hashedFamilies = new Map<string, number>();
  const bare = [...names].filter((name) => BARE.test(name));
  for (const name of names) {
    const [, prefix, suffix] = FAMILY.exec(name) ?? [];
    if (prefix && looksHashed(suffix!)) hashedFamilies.set(prefix, (hashedFamilies.get(prefix) ?? 0) + 1);
  }
  const bareHashed = bare.length >= BARE_SAMPLE && bare.filter(isHashed).length >= bare.length * BARE_HASHED_SHARE;
  return (name) => {
    if (isHashed(name)) return true;
    const prefix = FAMILY.exec(name)?.[1];
    // One hash under a prefix ("btn-1a2b3c4") does not make the other classes of that prefix ("btn-primary") hashes.
    if (prefix && (hashedFamilies.get(prefix) ?? 0) >= 2) return true;
    return bareHashed && BARE.test(name);
  };
}
