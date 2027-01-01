/**
 * # Running a circuit
 *
 * One pass over the gates in their order is one tick of the clock. Every wire is a number of 32 bits here, and each of its bits belongs
 * to a run of its own, since *and* does not care what its bits are about. So 32 runs with different inputs cost no more than one.
 */

import { AND, CHOOSE, CONSTANT, DIFFERS, latchesOf, type Circuit, type Named, type Wire } from './circuit.ts';

export const LANES = 32;

/** The number on every input, tick by tick. */
export type Film = readonly (readonly bigint[])[];
export type Simulator = ReturnType<typeof createSimulator>;

export function createSimulator(circuit: Circuit) {
  const { count, kind, a, b, c } = circuit.nodes;
  /** By node: what it is in each of the 32 runs. */
  const now = new Int32Array(count);
  const latches = latchesOf(circuit);
  const kept = new Int32Array(latches.length);

  const read = (wire: Wire) => now[wire >> 1] ^ -(wire & 1);

  function settle() {
    for (let node = 0; node < count; node++) {
      switch (kind[node]) {
        case CONSTANT: now[node] = -1; break;
        case AND: now[node] = read(a[node]) & read(b[node]); break;
        case DIFFERS: now[node] = read(a[node]) ^ read(b[node]); break;
        case CHOOSE: {
          const condition = read(a[node]);
          now[node] = (condition & read(b[node])) | (~condition & read(c[node]));
        }
      }
    }
  }

  function reset() {
    now.fill(0);
    for (const { node, start } of latches) now[node] = start ? -1 : 0;
    settle();
  }

  reset();
  return {
    now,
    reset,
    read,
    settle,
    /** Puts a number on an input, the same in all runs. Then `settle` has to be called. */
    put(input: Named, value: bigint) {
      input.bits.forEach((bit, i) => (now[bit >> 1] = (value >> BigInt(i)) & 1n ? -1 : 0));
    },
    /** All registers take in what stands before them, at once. */
    tick() {
      latches.forEach(({ next }, i) => (kept[i] = read(next)));
      latches.forEach(({ node }, i) => (now[node] = kept[i]));
      settle();
    },
    /** The number on a row of wires in one of the runs. */
    number: (bits: readonly Wire[], lane = 0) => bits.reduce((sum, wire, i) => sum | (BigInt((read(wire) >>> lane) & 1) << BigInt(i)), 0n),
  };
}
