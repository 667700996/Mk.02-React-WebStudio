/**
 * # What seems to be so
 *
 * A claim can be true and still not follow from itself, because it leaves out what the chip never does. The missing part is most often
 * simple: a bit that never changes, two that always agree, two that are never set together. So the chip is run for a while with random
 * inputs, and whatever was never seen to be otherwise is written down as a guess. A wrong guess does no harm, since each of them has to
 * be proven too, but it takes time to find out.
 */

import { mulberry32 } from '../../lib/property.ts';
import { feedsOf, type Circuit } from '../logic/circuit.ts';
import { createSimulator } from '../logic/simulate.ts';

const TICKS = 400;
/** More remembered bits than this make too many pairs. */
const MOST_BITS = 160;

/** Pairs of wires of which one is true at every tick, or so it seems. The same wire twice says that it always is. */
export type Guess = readonly [number, number];

/** The bits that are remembered, those first that a claim looks at through the fewest gates. */
function nearest({ nodes, registers, claims }: Circuit): number[] {
  const next = new Map(registers.flatMap(({ bits, next }) => bits.map((bit, i) => [bit >> 1, next[i]] as const)));
  const seen = new Set(claims.map(({ wire }) => wire >> 1));
  // What is added on the way is gone through as well.
  for (const node of seen) for (const wire of next.has(node) ? [next.get(node)!] : feedsOf(nodes, node)) seen.add(wire >> 1);
  return [...seen].filter((node) => next.has(node));
}

export function guessesFor(circuit: Circuit): Guess[] {
  const random = mulberry32(1);
  const simulator = createSimulator(circuit);
  const bits = nearest(circuit).slice(0, MOST_BITS).sort((a, b) => a - b).map((node) => 2 * node);
  const wires = bits.flatMap((bit) => [bit, bit ^ 1]);
  /** By pair: whether it was ever seen that neither was true. */
  const failed = new Uint8Array(wires.length ** 2);
  /** Runs in which something happened that the chip is told never to meet. */
  let alive = -1;
  for (let tick = 0; tick < TICKS && alive; tick++) {
    for (const input of circuit.inputs) for (const bit of input.bits) simulator.now[bit >> 1] = random() * 2 ** 32;
    simulator.settle();
    for (const { mode, wire } of circuit.claims) if (mode === 'assume') alive &= simulator.read(wire);
    for (let i = 0; i < wires.length; i++) {
      const missing = ~simulator.read(wires[i]) & alive;
      if (missing) for (let k = i; k < wires.length; k++) if (missing & ~simulator.read(wires[k])) failed[i * wires.length + k] = 1;
    }
    simulator.tick();
  }
  const always = wires.map((_, i) => !failed[i * wires.length + i]);
  return wires.flatMap((one, i) => wires.slice(i).flatMap((other, k): Guess[] => {
    if (failed[i * wires.length + i + k] || other === (one ^ 1)) return [];
    // What is always true makes every pair it stands in true as well.
    return k > 0 && (always[i] || always[i + k]) ? [] : [[one, other]];
  }));
}
