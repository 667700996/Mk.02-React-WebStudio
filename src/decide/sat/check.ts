/**
 * # The doubter
 *
 * Follows a proof from its first clause to its last without knowing how it was found. A new clause is taken to be false. If then, by
 * nothing but following, a contradiction comes up, the clause was right. It has its own way of following and takes nothing over from the
 * search, and it finds out more than yes or no: which clauses each step really used. Read backwards from the empty clause, that leaves
 * the part of the proof that carries it, and the part of the question that could not be answered.
 *
 * What comes out names its reasons, so that a much smaller program can check it once more.
 */

import { createLists } from '../../ground/collections/lists.ts';
import { createTape } from '../../ground/collections/tape.ts';
import type { Formula, Literal } from './formula.ts';
import { stepsOf, type Reasoned } from './proof.ts';

export type Checked =
  | {
      sound: true;
      reasoned: Reasoned;
      /** Which clauses of the formula the proof rests on, and how many of its steps name each clause of the formula. */
      needed: number[];
      uses: Int32Array;
      /** Steps of the proof before anything was left out. */
      steps: number;
    }
  | { sound: false; /** The first step that does not follow, or the number of steps if the empty clause is missing. */ at: number };

/** The same for two clauses with the same literals, in whatever order: the search and the doubter each keep their own. Seldom the same for others. */
function fingerprint(literals: ArrayLike<number>): number {
  let [sum, mix] = [literals.length, 0];
  for (let i = 0; i < literals.length; i++) {
    let h = Math.imul(literals[i] + 1, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    sum = (sum + (h ^ (h >>> 13))) | 0;
    mix ^= Math.imul(h ^ (h >>> 16), 0xc2b2ae35);
  }
  return sum * 0x200000 + (mix >>> 11);
}

/**
 * `goal`: a clause to be proven instead of the empty one, which is what assumptions leave behind. `onStep` hears now and then how many
 * steps have been gone through.
 */
export function checkProof(formula: Formula, words: Int32Array, goal: readonly Literal[] = [], onStep?: (steps: number) => void): Checked {
  const { variables } = formula;
  const values = new Int8Array(2 * variables);
  const reasons = new Int32Array(variables).fill(-1);
  const trail = new Int32Array(variables);
  const wanted = new Uint8Array(variables);
  /** By literal: the clauses that are watched at it, each after another literal of it. */
  const watches = createLists(2 * variables);
  /** The literals of all clauses, one after another, and where each clause begins and what it was derived from. */
  const clauses = createTape();
  const starts: number[] = [];
  const sizes: number[] = [];
  const because: (readonly number[])[] = [];
  const gone: boolean[] = [];
  /** Where a clause that is to be forgotten can be found. Short proofs forget none, so it is only made for the first. */
  let byPrint: Map<number, number[]> | null = null;
  let trailed = 0;
  let followed = 0;
  /** The clause that is false under what holds for good, once there is one. */
  let end = -1;

  const literalsOf = (id: number) => clauses.data.subarray(starts[id], starts[id] + sizes[id]);
  const remember = (id: number, prints: Map<number, number[]>) => {
    const print = fingerprint(literalsOf(id));
    const alike = prints.get(print);
    if (alike) alike.push(id);
    else prints.set(print, [id]);
  };
  const settle = (l: Literal, reason: number) => {
    values[l] = 1;
    values[l ^ 1] = -1;
    reasons[l >> 1] = reason;
    trail[trailed++] = l;
  };

  function follow(): number {
    const pool = clauses.data;
    while (followed < trailed) {
      const wrong = trail[followed++] ^ 1;
      const size = watches.size[wrong];
      let kept = 0;
      let broken = -1;
      let i = 0;
      while (i < size && broken < 0) {
        const entry = watches.start[wrong] + i;
        const other = watches.pool[entry];
        const id = watches.pool[entry + 1];
        i += 2;
        if (gone[id]) continue;
        let elsewhere = false;
        let first = other;
        if (values[other] <= 0) {
          const from = starts[id];
          if (pool[from] === wrong) {
            pool[from] = pool[from + 1];
            pool[from + 1] = wrong;
          }
          first = pool[from];
          if (values[first] <= 0) {
            for (let k = from + 2, stop = from + sizes[id]; k < stop; k++) {
              const candidate = pool[k];
              if (values[candidate] < 0) continue;
              pool[k] = wrong;
              pool[from + 1] = candidate;
              watches.push(candidate, first);
              watches.push(candidate, id);
              elsewhere = true;
              break;
            }
          }
        }
        if (elsewhere) continue;
        const to = watches.start[wrong] + kept;
        watches.pool[to] = first;
        watches.pool[to + 1] = id;
        kept += 2;
        if (values[first] < 0) broken = id;
        else if (values[first] === 0) settle(first, id);
      }
      const at = watches.start[wrong];
      watches.pool.copyWithin(at + kept, at + i, at + size);
      watches.size[wrong] = kept + size - i;
      if (broken >= 0) return broken;
    }
    return -1;
  }

  /** The clauses that lead to a broken one, in the order in which they come to bear. `but`: a literal that is taken to be false. */
  function reasonsFor(broken: number, but = -1): number[] {
    const used = [broken];
    for (const l of literalsOf(broken)) if (l !== but) wanted[l >> 1] = 1;
    for (let i = trailed - 1; i >= 0; i--) {
      const v = trail[i] >> 1;
      if (!wanted[v]) continue;
      wanted[v] = 0;
      if (reasons[v] < 0) continue;
      used.push(reasons[v]);
      for (const l of literalsOf(reasons[v])) if (l !== trail[i]) wanted[l >> 1] = 1;
    }
    return used.reverse();
  }

  /** Takes a clause in, for good, with all that comes of it. */
  function hold(from: ArrayLike<number>, reason: readonly number[]) {
    const literals: Literal[] = [];
    for (let i = 0; i < from.length; i++) if (!literals.includes(from[i])) literals.push(from[i]);
    // The two that are watched must be the last to become false.
    if (trailed) literals.sort((a, b) => values[b] - values[a]);
    const id = starts.push(clauses.size) - 1;
    sizes.push(literals.length);
    because.push(reason);
    gone.push(false);
    for (const l of literals) clauses.push(l);
    if (byPrint) remember(id, byPrint);
    if (end >= 0 || literals.some((l) => literals.includes(l ^ 1))) return;
    const [a, b] = literals;
    if (literals.length > 1) {
      watches.push(a, b);
      watches.push(a, id);
      watches.push(b, a);
      watches.push(b, id);
    }
    if (literals.length === 0 || values[a] < 0) end = id;
    else if (values[a] === 0 && (literals.length === 1 || values[b] < 0)) {
      settle(a, id);
      end = follow();
    }
  }

  /** Why a clause follows from the ones held, or null if following alone does not show it. */
  function derive(literals: ArrayLike<number>): number[] | null {
    if (end >= 0) return reasonsFor(end);
    const before = trailed;
    let used: number[] | null = null;
    for (let i = 0; i < literals.length && !used; i++) {
      const l = literals[i];
      // It holds already: the clause that made it true is reason enough.
      if (values[l] > 0) {
        if (reasons[l >> 1] >= 0) used = reasonsFor(reasons[l >> 1], l);
        else used = []; // It names a literal and its opposite.
      } else if (values[l] === 0) settle(l ^ 1, -1);
    }
    if (!used) {
      const broken = follow();
      if (broken >= 0) used = reasonsFor(broken);
    }
    while (trailed > before) {
      const l = trail[--trailed];
      values[l] = values[l ^ 1] = 0;
      reasons[l >> 1] = -1;
    }
    followed = trailed;
    return used;
  }

  for (const clause of formula.clauses) hold(clause, []);
  let step = 0;
  for (const { removed, literals } of stepsOf(words)) {
    if (end >= 0) break;
    step += 1;
    if (step % 256 === 0) onStep?.(step);
    if (removed) {
      if (!byPrint) {
        byPrint = new Map();
        for (let id = 0; id < starts.length; id++) remember(id, byPrint);
      }
      const ids = byPrint.get(fingerprint(literals)) ?? [];
      // What holds for good keeps its reason, whatever the search has forgotten.
      const at = ids.findIndex((id) => sizes[id] === literals.length && literalsOf(id).every((l) => literals.includes(l) && !(values[l] > 0 && reasons[l >> 1] === id)));
      if (at >= 0) gone[ids.splice(at, 1)[0]] = true;
      continue;
    }
    if (literals.length === 0) return { sound: false, at: step - 1 }; // Nothing is broken, so it does not follow.
    const used = derive(literals);
    if (!used) return { sound: false, at: step - 1 };
    hold(literals, used);
  }
  const last = derive(goal);
  if (!last) return { sound: false, at: step };

  const given = formula.clauses.length;
  const carries = new Uint8Array(starts.length);
  for (const id of last) carries[id] = 1;
  for (let id = starts.length - 1; id >= given; id--) if (carries[id]) for (const other of because[id]) carries[other] = 1;
  const uses = new Int32Array(given);
  const name = (id: number) => id < given && (uses[id] += 1);
  last.forEach(name);
  for (let id = given; id < starts.length; id++) if (carries[id]) because[id].forEach(name);
  const steps = starts.flatMap((_, id) => (id >= given && carries[id] ? [{ id, literals: [...literalsOf(id)], because: [...because[id]] }] : []));
  return {
    sound: true,
    steps: step,
    uses,
    needed: formula.clauses.flatMap((_, id) => (carries[id] ? [id] : [])),
    reasoned: { formula, steps: [...steps, { id: starts.length, literals: [...goal], because: last }] },
  };
}
