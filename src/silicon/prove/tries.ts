/**
 * # Trying at random
 *
 * This is how chips are mostly tested: numbers go in at random, for as long as there is time. It finds what happens often. What happens
 * once in four billion runs it does not find, and it can never say that there is nothing. Here it runs beside the proof, so that the two
 * can be compared.
 */

import { reluctant } from '../../ground/reluctant.ts';
import type { Circuit } from '../logic/circuit.ts';
import { createFeed, keeping } from '../logic/feed.ts';
import { createSimulator, LANES, type Film } from '../logic/simulate.ts';

/** After so many ticks a run begins again at the start, or after a multiple of them: some things only happen to those who wait. */
const LENGTH = 64;
const LONGEST = 64 * LENGTH;

export function createTries(circuit: Circuit, seed = 1) {
  const simulator = createSimulator(circuit);
  let state = seed | 1;
  const { put, film } = createFeed(circuit, simulator, LONGEST, () => {
    state ^= state << 13;
    state ^= state >>> 17;
    return (state ^= state << 5);
  });
  const patience = reluctant();
  const another = () => Math.min(LONGEST, LENGTH * patience.next().value);
  let end = another();
  let tick = 0;
  let runs = -1;
  let ticks = 0;
  return {
    /** Goes on for so many ticks, or until something breaks. Answers with all ticks so far, and with what went in when it broke. */
    go(more: number): { ticks: number; broken: { claim: number; film: Film } | null } {
      for (let i = 0; i < more; i++) {
        put(tick);
        simulator.settle();
        runs = keeping(circuit, simulator, runs);
        const failing = circuit.claims.map(({ mode, wire }) => (mode === 'always' ? ~simulator.read(wire) & runs : 0));
        const claim = failing.findIndex(Boolean);
        const broken = claim < 0 ? null : { claim, film: film(LANES - 1 - Math.clz32(failing[claim]), tick + 1) };
        // A run that met what is assumed never to happen tries nothing any more.
        for (let left = runs; left; left &= left - 1) ticks += 1;
        tick += 1;
        // Where every run has met what is ruled out, there is nothing to wait for.
        if (tick < end && runs) simulator.tick();
        else {
          simulator.reset();
          end = another();
          tick = 0;
          runs = -1;
        }
        if (broken) return { ticks, broken };
      }
      return { ticks, broken: null };
    },
  };
}
