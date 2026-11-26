import { byStability, type Candidate } from './steps';

export interface Evaluation<T> {
  score: number[];
  perfect: boolean;
  uncovered: T[];
}

interface Found<T> {
  selector: string;
  evaluation: Evaluation<T>;
}

const MAX_PARTS = 3;

function compareScores(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
}

function bestOf<T>(
  candidates: Candidate[],
  evaluate: (selector: string) => Evaluation<T> | null,
  prefix: string | null,
): Found<T> | null {
  const list = (selector: string) => (prefix ? `${prefix}, ${selector}` : selector);
  const unique = new Map(candidates.map((candidate) => [candidate.selector, candidate]));
  let best: (Found<T> & { candidate: Candidate }) | null = null;
  for (const candidate of [...unique.values()].sort(byStability)) {
    const selector = list(candidate.selector);
    const evaluation = evaluate(selector);
    if (!evaluation || (best && compareScores(evaluation.score, best.evaluation.score) <= 0)) continue;
    best = { selector, evaluation, candidate };
    if (evaluation.perfect) break;
  }
  if (!best) return null;
  // An anchor that reads nothing more than the selector without it is one more thing a redesign can break.
  for (const suffix of best.candidate.suffixes) {
    const evaluation = evaluate(list(suffix));
    if (evaluation && compareScores(evaluation.score, best.evaluation.score) >= 0)
      return { selector: list(suffix), evaluation };
  }
  return best;
}

/**
 * The best scoring selector, the most stable among equals. While something stays uncovered, a selector list grows
 * by a candidate built from the first uncovered target, as long as that improves the score.
 */
export function searchSelector<T>(
  first: T,
  candidatesFor: (target: T) => Candidate[],
  evaluate: (selector: string) => Evaluation<T> | null,
): string | null {
  let best: Found<T> | undefined;
  let target: T | undefined = first;
  for (let part = 0; part < MAX_PARTS && target !== undefined; part++) {
    const found: Found<T> | null = bestOf(candidatesFor(target), evaluate, best?.selector ?? null);
    if (!found || (best && compareScores(found.evaluation.score, best.evaluation.score) <= 0)) break;
    best = found;
    target = found.evaluation.uncovered[0];
  }
  return best?.selector ?? null;
}
