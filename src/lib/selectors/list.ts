const COMBINATORS = new Set([' ', '>', '+', '~']);

function splitTopLevel(selector: string, separators: Set<string>): string[] {
  const parts: string[] = [];
  let quote = '';
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= selector.length; i++) {
    const char = selector[i];
    if (char === undefined || (!quote && depth === 0 && separators.has(char))) {
      const part = selector.slice(start, i).trim();
      if (part) parts.push(part);
      start = i + 1;
    } else if (quote) {
      if (char === quote) quote = '';
    } else if (char === "'" || char === '"') quote = char;
    else if (char === '[' || char === '(') depth++;
    else if (char === ']' || char === ')') depth--;
  }
  return parts;
}

export const selectorList = (selector: string) => splitTopLevel(selector, new Set([',']));

/** The part after the last combinator, which matches the element itself: "a.offer" of "ul > li a.offer". */
export const lastCompound = (selector: string) => splitTopLevel(selector, COMBINATORS).at(-1) ?? '';
