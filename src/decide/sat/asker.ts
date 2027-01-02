/**
 * # Asking again and again
 *
 * Most things are not settled by one question. The gates grow while something is being looked into, and each question builds on those
 * before it, so one solver hears all of them and keeps what it has learned. What it says is only as good as the search. So whatever is
 * given out as impossible in the end is asked once more from nothing, and then the proof has to pass two checkers.
 */

import { checkProof } from './check.ts';
import type { Formula, Literal } from './formula.ts';
import type { Gates } from './gates.ts';
import { createProof } from './proof.ts';
import { recheck } from './recheck.ts';
import { createSolver } from './solver.ts';

/** What may still be searched for many questions together, as values that are followed. So it runs out at the same place on every computer. */
export type Effort = { left: number };
/** Contradictions after which it is looked how much is left. */
const SLICE = 500;

function search(solver: ReturnType<typeof createSolver>, assumptions: readonly Literal[], conflicts: number, effort?: Effort) {
  if (!effort) return solver.solve(assumptions, conflicts);
  for (let left = conflicts; left > 0 && effort.left > 0; left -= SLICE) {
    const before = solver.stats.propagations;
    const verdict = solver.solve(assumptions, Math.min(left, SLICE));
    effort.left -= solver.stats.propagations - before;
    if (verdict !== 'unknown') return verdict;
  }
  return 'unknown';
}

/** A question that grows: the solver is told only what is new. */
export function createAsker(gates: Gates, conflicts: number, effort?: Effort) {
  const solver = createSolver();
  let told = 0;
  return {
    gates,
    /** Values that were followed so far, as a measure of effort that is the same on every computer. */
    followed: () => solver.stats.propagations,
    ask(assumptions: readonly Literal[]) {
      const { variables, clauses } = gates.formula();
      solver.reserve(variables);
      for (; told < clauses.length; told++) solver.add(clauses[told]);
      return search(solver, assumptions, conflicts, effort);
    },
    holds: (l: Literal) => solver.model()![l >> 1] !== (l & 1),
  };
}

/** How many steps a checked proof takes that this formula cannot be, or null if there is none within the budget. */
export function refute(formula: Formula, conflicts: number, effort?: Effort): number | null {
  const proof = createProof();
  const solver = createSolver({ proof });
  solver.reserve(formula.variables);
  for (const clause of formula.clauses) solver.add(clause);
  if (search(solver, [], conflicts, effort) !== 'impossible') return null;
  const checked = checkProof(formula, proof.words());
  return checked.sound && recheck(checked.reasoned) ? checked.reasoned.steps.length : null;
}
