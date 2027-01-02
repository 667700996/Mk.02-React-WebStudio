/**
 * # Questions that always have the same answer
 *
 * A prover takes what is given and something that should follow from it. Either there is a proof that two checkers have gone through, or
 * it gives up. It remembers both, since the copies of a loop ask for the same thing many times.
 */

import { refute, type Effort } from '../../decide/sat/asker.ts';
import { createGates } from '../../decide/sat/gates.ts';
import { createWiring } from './bits.ts';
import { swept } from './sweep.ts';
import type { Term, Terms } from './terms.ts';

/** Contradictions for a question as it stands, for one about a part of it, and for what is left of it then. */
export const CONFLICTS = 1500;
const FOR_PARTS = 600;
const FOR_THE_REST = 20_000;

export const same = (terms: Terms, a: Term, b: Term) => terms.apply('eq', 1, [a, b]);

/** The steps of a checked proof that something always holds, or null if there is none within so many contradictions. */
export function ask(terms: Terms, given: readonly Term[], claim: Term, conflicts: number, effort?: Effort): number | null {
  if (terms.numberIn(claim) === 1n) return 0;
  const gates = createGates();
  const wiring = createWiring(gates, terms);
  for (const term of given) gates.require(wiring.literalOf(term));
  gates.require(wiring.literalOf(claim) ^ 1);
  return refute(gates.formula(), conflicts, effort);
}

/** The same with more patience: at once first, and then from the inside out. What was asked before is not asked again. */
export function createProver(terms: Terms, effort: Effort) {
  const keyOf = (given: readonly Term[], holds: Term) => [holds, ...new Set(given)].join();
  const answers = new Map<string, number | null>();
  const tooHard = new Set<string>();
  function work(given: readonly Term[], holds: Term): number | null {
    const atOnce = ask(terms, given, holds, CONFLICTS, effort);
    if (atOnce !== null) return atOnce;
    let steps = 0;
    const left = swept(terms, holds, (one, other) => {
      const more = ask(terms, given, same(terms, one, other), FOR_PARTS, effort);
      steps += more ?? 0;
      return more !== null;
    });
    const rest = ask(terms, given, left, FOR_THE_REST, effort);
    return rest === null ? null : steps + rest;
  }
  return {
    prove(given: readonly Term[], holds: Term): number | null {
      const key = keyOf(given, holds);
      if (!answers.has(key)) answers.set(key, work(given, holds));
      return answers.get(key)!;
    },
    /** What was proven together with other things need not be proven again. */
    note: (given: readonly Term[], holds: Term) => void answers.set(keyOf(given, holds), 0),
    isProven: (given: readonly Term[], holds: Term) => (answers.get(keyOf(given, holds)) ?? null) !== null,
    /** What could not be settled in a hurry. Copies of a loop ask the same thing many times. */
    giveUp: (given: readonly Term[], holds: Term) => void tooHard.add(keyOf(given, holds)),
    isHard: (given: readonly Term[], holds: Term) => tooHard.has(keyOf(given, holds)),
  };
}
