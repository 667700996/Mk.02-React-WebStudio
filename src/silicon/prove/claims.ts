/**
 * # What a chip claims about itself
 *
 * A claim holds if no inputs, over any number of ticks, ever break it. Two questions take turns. Can it be broken within so many ticks of
 * the start? If so, the inputs that do it are a film, and as the ticks are counted up from one there is no shorter one. If not: can it
 * break right after it has held for so many ticks, from any state at all? If that cannot be either, it holds for ever. Claims help each
 * other in this, and so do the guesses.
 *
 * What is assumed is taken for granted. If it cannot be met at all, every claim would hold for nothing, so that is asked as well.
 *
 * What is found is not believed. It is asked once more, and only counts if both proofs pass the checkers.
 */

import { createAsker } from '../../decide/sat/asker.ts';
import type { Literal } from '../../decide/sat/formula.ts';
import { createGates, type Gates } from '../../decide/sat/gates.ts';
import { trimmed, type Circuit } from '../logic/circuit.ts';
import type { Film } from '../logic/simulate.ts';
import { certify, met, type Wish } from './certify.ts';
import { guessesFor } from './guess.ts';
import { createUnrolling } from './unroll.ts';

export type Finding =
  /** No claim is broken within so many ticks of the start. */
  | { kind: 'safe'; ticks: number }
  /** `claims` are places in the list of the circuit. `steps` is the length of both proofs together, `helpers` how many guesses they lean on. */
  | { kind: 'proven'; claims: number[]; ticks: number; steps: number; helpers: number }
  | { kind: 'broken'; claim: number; film: Film }
  /** Not settled, though nothing goes wrong within so many ticks. */
  | { kind: 'open'; claims: number[]; ticks: number }
  /** At this tick nothing can go in that keeps to what is assumed, whatever went in before. */
  | { kind: 'stuck'; tick: number };

type Budget = {
  /** Ticks to look ahead from the start, at least and as long as it is easy, and to look back from anywhere. */
  ticks?: number;
  far?: number;
  depth?: number;
  /** Contradictions for one question. */
  conflicts?: number;
};
/** With more clauses than this no further tick is added. */
const MOST_CLAUSES = 1_500_000;
/** So many times in a row the second question may be too hard before it is no longer asked. */
const PATIENCE = 2;
/** Values that may be followed in weeding out wrong guesses. If there are too many of those, the claims have to do without. */
const EFFORT = 20_000_000;
/** The same for looking beyond the usual ticks, and the clauses that it may take. */
const EASY = 10_000_000;
const EASY_CLAUSES = 300_000;

type Question = {
  asker: ReturnType<typeof createAsker>;
  /** What a wish comes to at the tick that is asked about. */
  now: (wish: number) => Literal;
  /** What is known if all of these have held until then. */
  held: (team: readonly number[]) => Literal[];
};
/**
 * What is left of a team when whatever can fail is taken out, or null if that is too hard to tell. An answer is one way to fail, and
 * everything that fails in it goes at once: thousands of wrong guesses take a few dozen questions. `purse` is the effort that is left.
 */
function sift({ asker, now, held }: Question, team: readonly number[], isWorthIt: (wish: number) => boolean, purse = { effort: Infinity }): number[] | null {
  let left = [...team];
  while (left.some(isWorthIt)) {
    if (purse.effort < 0) return null;
    const before = asker.followed();
    const wires = left.map(now);
    const verdict = asker.ask([...held(left), asker.gates.and(...wires) ^ 1]);
    purse.effort -= asker.followed() - before;
    if (verdict !== 'possible') return verdict === 'impossible' ? left : null;
    left = left.filter((_, i) => asker.holds(wires[i]));
  }
  return [];
}

/** Settles one claim after the other and tells what it finds on the way. */
export function* settle(whole: Circuit, { ticks: most = 64, far = most < 64 ? most : 1000, depth = 24, conflicts = 40_000 }: Budget = {}): Generator<Finding> {
  const circuit = trimmed({ ...whole, outputs: [], wires: [] });
  const { claims } = circuit;
  const assumed = claims.filter(({ mode }) => mode === 'assume').map(({ wire }) => wire);
  const guesses = guessesFor(circuit);
  /** What is looked at: the claims first, then the guesses. Each is a list of wires of which one has to be true. */
  const wishes: readonly Wish[] = [...claims.map(({ wire }) => [wire]), ...guesses];
  const isClaim = (wish: number) => wish < claims.length;
  let open = [...claims.keys()].filter((i) => claims[i].mode === 'always');
  let hopes = [...guesses.keys()].map((i) => claims.length + i);
  const known: number[] = [];
  /** Whether every claim is known to hold at every tick so far. */
  let clear = true;

  const begun = createGates();
  const start = createUnrolling(circuit, begun, false);
  const fromStart = createAsker(begun, conflicts);
  const free = createGates();
  const anywhere = createUnrolling(circuit, free, true);
  const fromAnywhere = createAsker(free, conflicts);
  const next = (gates: Gates, unrolling: typeof start) => {
    const frame = unrolling.add();
    for (const wire of assumed) gates.require(frame.of(wire));
    return frame;
  };

  next(free, anywhere);
  let patience = PATIENCE;
  const purse = { effort: EFFORT };
  let checked = 0;
  // What is assumed is looked at for a while even if no claim is left.
  const goesOn = () => {
    const usual = open.length ? most : assumed.length ? depth : 0;
    const isEasy = begun.formula().clauses.length < EASY_CLAUSES && fromStart.followed() < EASY;
    return checked < usual || (usual > 0 && checked < (open.length ? far : far / 4) && isEasy);
  };
  while (goesOn() && begun.formula().clauses.length < MOST_CLAUSES) {
    const ticks = checked + 1;
    const frame = next(begun, start);
    if (assumed.length && fromStart.ask([]) === 'impossible') return yield { kind: 'stuck', tick: ticks };
    for (const claim of open) {
      const l = met(begun, frame, wishes[claim]);
      const verdict = fromStart.ask([l ^ 1]);
      if (verdict === 'possible') yield { kind: 'broken', claim, film: start.film(fromStart.holds) };
      if (verdict === 'impossible') begun.require(l);
      else open = open.filter((other) => other !== claim);
      clear &&= verdict === 'impossible';
      if (verdict === 'unknown') yield { kind: 'open', claims: [claim], ticks: checked };
    }
    checked = ticks;
    if (!open.length) continue;
    if (clear) yield { kind: 'safe', ticks };
    if (ticks > depth || !patience) continue;
    // A guess that fails from the start is no use to anyone.
    hopes = sift({ asker: fromStart, now: (wish) => met(begun, frame, wishes[wish]), held: () => [] }, hopes, () => true, purse) ?? [];

    // From anywhere: all that is hoped for has held for so many ticks, and now something of it fails.
    const last = next(free, anywhere);
    for (const earlier of anywhere.frames.slice(0, -1)) free.require(anywhere.differ(earlier, last));
    const before = anywhere.frames.slice(0, -1);
    const question: Question = {
      asker: fromAnywhere,
      now: (wish) => met(free, last, wishes[wish]),
      held: (team) => before.flatMap((earlier) => team.map((wish) => met(free, earlier, wishes[wish]))),
    };
    // What stands on its own feet has the shorter proof, and the guesses are only asked for help if nothing does.
    let together = sift(question, open, isClaim);
    if (!together?.length && hopes.length) together = sift(question, [...open, ...hopes], isClaim, purse);
    if (!together) patience -= 1;
    const proven = (together ?? []).filter(isClaim);
    if (!together || !proven.length) continue;
    const of = (these: readonly number[]) => these.map((wish) => wishes[wish]);
    const steps = certify(circuit, of(together), of(known), ticks, conflicts * 4);
    if (steps === null) continue;
    yield { kind: 'proven', claims: proven, ticks, steps, helpers: together.length - proven.length };
    known.push(...together);
    open = open.filter((claim) => !together.includes(claim));
    hopes = hopes.filter((wish) => !together.includes(wish));
    for (const { frames, gates } of [{ frames: start.frames, gates: begun }, { frames: anywhere.frames, gates: free }]) {
      for (const at of frames) for (const wish of together) gates.require(met(gates, at, wishes[wish]));
    }
  }
  if (open.length) yield { kind: 'open', claims: open, ticks: checked };
}
