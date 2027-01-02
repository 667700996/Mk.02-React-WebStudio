/**
 * # A run to begin with
 *
 * Before anybody asks for something, a chip is shown at work with numbers at random. Where something is assumed that chance does not
 * meet, such as one number out of thousands, the numbers are searched for.
 */

import { createAsker } from '../../decide/sat/asker.ts';
import { createGates } from '../../decide/sat/gates.ts';
import type { Circuit } from '../logic/circuit.ts';
import { anyFilm } from '../logic/feed.ts';
import type { Film } from '../logic/simulate.ts';
import { createUnrolling } from './unroll.ts';

/** Contradictions and clauses that this may take: it is only what is seen first. */
const PATIENCE = 2_000;
const ROOM = 200_000;

/** A run of so many ticks that keeps to what is assumed, or the longest that is soon found. If there is none, one tick of zeros. */
export function openingOf(circuit: Circuit, ticks: number): Film {
  let film = anyFilm(circuit, ticks);
  const gates = createGates();
  const unrolling = createUnrolling(circuit, gates, false);
  const { ask, holds } = createAsker(gates, PATIENCE);
  while (film.length < ticks && unrolling.frames.length < ticks && gates.formula().clauses.length < ROOM) {
    const { of } = unrolling.add();
    for (const { mode, wire } of circuit.claims) if (mode === 'assume') gates.require(of(wire));
    if (ask([]) !== 'possible') break;
    if (unrolling.frames.length > film.length) film = unrolling.film(holds);
  }
  return film.length ? film : [circuit.inputs.map(() => 0n)];
}
