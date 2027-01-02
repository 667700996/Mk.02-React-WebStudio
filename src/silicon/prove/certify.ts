/**
 * # Asked once more
 *
 * While a claim is being settled, questions grow out of each other and share what was learned. That is quick, but a mistake there would
 * go unnoticed. So whatever is said to hold is asked again from nothing, as two formulas of their own: can one of these fail within so
 * many ticks of the start, and can one fail right after all of them have held for so many ticks? Both have to be impossible, with a proof
 * that passes two checkers.
 */

import { refute } from '../../decide/sat/asker.ts';
import type { Formula, Literal } from '../../decide/sat/formula.ts';
import { createGates, YES, type Gates } from '../../decide/sat/gates.ts';
import type { Circuit, Wire } from '../logic/circuit.ts';
import { createUnrolling, type Frame } from './unroll.ts';

/** Wires of which one has to be true at every tick. */
export type Wish = readonly Wire[];
export const met = (gates: Gates, { of }: Frame, wish: Wish) => gates.or(...wish.map(of));

/** The two questions about `wishes`, given that all of `known` always holds: together they are true only if a wish can fail. */
function questionsFor(circuit: Circuit, wishes: readonly Wish[], known: readonly Wish[], ticks: number): [atStart: Formula, later: Formula] {
  const ask = (anywhere: boolean) => {
    const gates = createGates();
    const { add, differ, frames } = createUnrolling(circuit, gates, anywhere);
    /** Whether what is assumed was met until now. A failure counts even if nothing could go in after it. */
    let kept: Literal = YES;
    const fine = Array.from({ length: anywhere ? ticks + 1 : ticks }, () => {
      const frame = add();
      kept = gates.and(kept, ...circuit.claims.flatMap(({ mode, wire }) => (mode === 'assume' ? [frame.of(wire)] : [])));
      for (const wish of known) gates.require(kept ^ 1, met(gates, frame, wish));
      for (const earlier of anywhere ? frames.slice(0, -1) : []) gates.require(differ(earlier, frame));
      return gates.or(kept ^ 1, gates.and(...wishes.map((wish) => met(gates, frame, wish))));
    });
    // From anywhere, only the last tick may be the one that fails.
    const failures: Literal[] = (anywhere ? fine.splice(-1) : fine.splice(0)).map((l) => l ^ 1);
    for (const l of fine) gates.require(l);
    gates.require(...failures);
    return gates.formula();
  };
  return [ask(false), ask(true)];
}

/** The length of both proofs together, or null if one of them is missing. */
export function certify(...[circuit, wishes, known, ticks, conflicts]: [...Parameters<typeof questionsFor>, conflicts: number]): number | null {
  let steps = 0;
  for (const question of questionsFor(circuit, wishes, known, ticks)) {
    const more = refute(question, conflicts);
    if (more === null) return null;
    steps += more;
  }
  return steps;
}
