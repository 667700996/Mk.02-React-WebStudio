/**
 * # The last word
 *
 * Checks a proof that names its reasons, in as little code as it takes. Whoever doubts a no can read this and has then to believe only
 * that the question was put into clauses as it was meant. A new clause is taken to be false. Each reason, in the order given, must then
 * have at most one literal that is not false, and that one is made true. The last must have none. There is nothing to find here and
 * nothing to choose.
 */

import type { Reasoned } from './proof.ts';

/** Whether every step follows from its reasons and the last one is the clause that was to be proven, the empty one if none is given. */
export function recheck({ formula, steps }: Reasoned, goal: readonly number[] = []): boolean {
  const clauses = new Map<number, readonly number[]>(formula.clauses.map((clause, id) => [id, clause]));
  for (const { id, literals, because } of steps) {
    const wrong = new Set<number>(literals);
    let broken = literals.some((l) => wrong.has(l ^ 1));
    for (const reason of because) {
      const left = [...new Set(clauses.get(reason) ?? [])].filter((l) => !wrong.has(l));
      if (broken || !clauses.has(reason) || left.length > 1) return false;
      if (left.length === 0) broken = true;
      else wrong.add(left[0] ^ 1);
    }
    if (!broken || clauses.has(id)) return false;
    clauses.set(id, literals);
  }
  const last = steps.at(-1);
  return last !== undefined && last.literals.every((l) => goal.includes(l));
}
