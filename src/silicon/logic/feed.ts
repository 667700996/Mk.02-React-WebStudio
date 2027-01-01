/**
 * # Numbers at random
 *
 * Feeds the 32 runs of a simulator with a random bit each, and writes down what went in. So whatever happens in one of them can be told
 * again from the first tick.
 */

import { mulberry32 } from '../../lib/property.ts';
import type { Circuit } from './circuit.ts';
import { createSimulator, LANES, type Film, type Simulator } from './simulate.ts';

/** `random` gives 32 bits at a time. */
export function createFeed({ inputs }: Circuit, { now }: Simulator, most: number, random: () => number) {
  const nodes = inputs.flatMap(({ bits }) => bits.map((bit) => bit >> 1));
  const fed = new Int32Array(nodes.length * most);
  return {
    /** Puts something on every input. The simulator still has to settle. */
    put(tick: number) {
      for (let i = 0; i < nodes.length; i++) now[nodes[i]] = fed[tick * nodes.length + i] = random();
    },
    /** What went into one of the runs, for so many ticks. */
    film(lane: number, ticks: number): Film {
      return Array.from({ length: ticks }, (_, tick) => {
        let at = tick * nodes.length;
        return inputs.map(({ bits }) => bits.reduce((sum, _, i) => sum | (BigInt((fed[at++] >>> lane) & 1) << BigInt(i)), 0n));
      });
    },
  };
}

/** Which of the runs keep to what is assumed, given those that did so until now. */
export const keeping = ({ claims }: Circuit, { read }: Simulator, runs: number) =>
  claims.reduce((left, { mode, wire }) => (mode === 'assume' ? left & read(wire) : left), runs);

/** A run at random, always the same one. It ends early, or before it began, if none of a few kept to what is assumed for longer. */
export function anyFilm(circuit: Circuit, ticks: number): Film {
  const simulator = createSimulator(circuit);
  const uniform = mulberry32(3);
  const { put, film } = createFeed(circuit, simulator, ticks, () => uniform() * 2 ** 32);
  let runs = -1;
  for (let tick = 0; tick < ticks; tick++) {
    put(tick);
    simulator.settle();
    const left = keeping(circuit, simulator, runs);
    if (!left) return film(LANES - 1 - Math.clz32(runs), tick);
    runs = left;
    simulator.tick();
  }
  return film(LANES - 1 - Math.clz32(runs), ticks);
}
