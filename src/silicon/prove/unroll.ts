/**
 * # Time laid out in space
 *
 * A circuit with memory is a question about time. Written out once for every tick, with the registers of one copy fed by the copy before,
 * it becomes a question about a large circuit without any memory. Such a question can be put into clauses. The first copy begins as the
 * chip does, or in any state at all.
 */

import type { Literal } from '../../decide/sat/formula.ts';
import { NO, YES, type Gates } from '../../decide/sat/gates.ts';
import { createSolver } from '../../decide/sat/solver.ts';
import { AND, CHOOSE, CONSTANT, DIFFERS, INPUT, latchesOf, type Circuit, type Wire } from '../logic/circuit.ts';
import type { Film } from '../logic/simulate.ts';

/** One tick: what every node is, as a condition that may hold or not. */
export type Frame = { of: (wire: Wire) => Literal };

export function createUnrolling(circuit: Circuit, gates: Gates, anywhere: boolean) {
  const { count, kind, a, b, c } = circuit.nodes;
  const latches = latchesOf(circuit);
  const frames: Frame[] = [];

  function add(): Frame {
    const values = new Int32Array(count);
    const of = (wire: Wire): Literal => values[wire >> 1] ^ (wire & 1);
    const before = frames.at(-1);
    for (const { node, next, start } of latches) values[node] = before ? before.of(next) : anywhere ? gates.wire() : start ? YES : NO;
    for (let node = 0; node < count; node++) {
      switch (kind[node]) {
        case CONSTANT: values[node] = YES; break;
        case INPUT: values[node] = gates.wire(); break;
        case AND: values[node] = gates.and(of(a[node]), of(b[node])); break;
        case DIFFERS: values[node] = gates.xor(of(a[node]), of(b[node])); break;
        case CHOOSE: values[node] = gates.choose(of(a[node]), of(b[node]), of(c[node]));
      }
    }
    const frame = { of };
    frames.push(frame);
    return frame;
  }

  /** Whether two ticks find the chip in different states. If a way to an accident goes in a circle, there is a shorter one. */
  const differ = (one: Frame, other: Frame): Literal => gates.or(...latches.map(({ node }) => gates.xor(one.of(2 * node), other.of(2 * node))));

  /** What goes in at every tick in the answer that was found. */
  const film = (holds: (l: Literal) => boolean): Film => frames.map(({ of }) =>
    circuit.inputs.map(({ bits }) => bits.reduce((sum, bit, i) => sum | (holds(of(bit)) ? 1n << BigInt(i) : 0n), 0n)));

  return { frames, add, differ, film };
}

/** A question that grows: the solver is told only what is new. */
export function createAsker(gates: Gates, conflicts: number) {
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
      return solver.solve(assumptions, conflicts);
    },
    holds: (l: Literal) => solver.model()![l >> 1] !== (l & 1),
  };
}
