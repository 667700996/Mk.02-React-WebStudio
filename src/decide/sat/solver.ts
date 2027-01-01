/**
 * # A search that learns from every mistake
 *
 * Assume something, follow what comes of it, and when that contradicts itself, find out why. The reason is a new clause. It rules out not
 * only the place where the search stands but every place that fails alike, so the search leaps back over all assumptions that had no part
 * in it. This is conflict-driven clause learning, and it settles questions with a million clauses that no list of cases could ever get
 * through.
 *
 * Almost all the time goes into following. For that each clause is watched at two of its literals only: while neither is false, it can
 * neither be broken nor force anything. The search may be paused after any number of conflicts and goes on from where it stood. What it
 * learned stays true for later questions on the same clauses, also under assumptions, and all of it can be written down as a proof.
 */

import { createHeap } from '../../ground/collections/heap.ts';
import { createLists } from '../../ground/collections/lists.ts';
import { createTape } from '../../ground/collections/tape.ts';
import { reluctant } from '../../ground/reluctant.ts';
import { createArena, HEADER } from './arena.ts';
import type { Literal } from './formula.ts';
import type { Proof } from './proof.ts';

export type Verdict = 'possible' | 'impossible' | 'unknown';

/** Someone who looks on. Is told of everything at once, in the middle of the search, and must be quick. */
export type Onlooker = {
  /** A literal was made true, at a depth of so many assumptions; `chosen` if by assuming it. */
  assigned(literal: Literal, depth: number, chosen: boolean): void;
  /** All that was assumed beyond this depth is taken back. */
  returned(depth: number): void;
  /** What the last contradiction taught. The array is only lent. */
  learned(literals: Int32Array, size: number): void;
};

export type SolverOptions = { proof?: Proof; onlooker?: Onlooker };
/** No clause: the literal was assumed, or stands alone. */
const NONE = -1;
/** Clauses on this few levels are kept for good, those up to the second bound as long as they are used. */
const KEEP = 2;
const PROMISING = 6;
/** Conflicts between two changes of mood, at first. */
const MOOD = 1000;

export function createSolver({ proof, onlooker }: SolverOptions = {}) {
  const arena = createArena();
  /** By literal: what to look at once it is false. Pairs of another literal of the clause and its address, inverted if it has just two. */
  const watches = createLists(0);

  let variables = 0;
  /** By literal: 1 if true, −1 if false, 0 if open. */
  let values = new Int8Array(0);
  /** By variable: how deep it was settled, by which clause, and which way it went last and in the best attempt. */
  let depths = new Int32Array(0);
  let reasons = new Int32Array(0);
  let last = new Int8Array(0);
  let best = new Int8Array(0);
  let scores = new Float64Array(0);
  let seen = new Uint8Array(0);
  /** By depth: the count in which it was last met. */
  let counted = new Int32Array(1);
  let count = 0;

  let trail = new Int32Array(0);
  let trailed = 0;
  let followed = 0;
  const depthStart: number[] = [];
  let bestTrail = 0;

  let broken = false;
  let gain = 1;
  let calm = false;
  const patience = reluctant();
  const stats = { conflicts: 0, decisions: 0, propagations: 0, restarts: 0, learned: 0, forgotten: 0 };
  let moodEnds = MOOD;
  let moods = 1;
  let restartAt = 0;
  let nextTidy = 2000;
  let tidied = 0;
  /** Moving averages of how many levels the learned clauses lie on, over some dozens and over some thousands of conflicts. */
  let recent = 0;
  let usual = 0;

  const open = createHeap((a, b) => scores[a] > scores[b]);

  const lesson = createTape(64);
  const pending: number[] = [];
  const marked: number[] = [];

  let assumed: readonly Literal[] = [];
  let searching = false;
  let failed: Literal[] = [];
  let model: Uint8Array | null = null;

  /** Makes room for variables up to this number. */
  function reserve(total: number) {
    if (total <= variables) return;
    const room = Math.max(total, 2 * depths.length);
    if (total > depths.length) {
      const wider = <T extends Int8Array | Uint8Array | Int32Array | Float64Array>(old: T, size: number): T => {
        const next = new (old.constructor as new (size: number) => T)(size);
        next.set(old);
        return next;
      };
      values = wider(values, 2 * room);
      depths = wider(depths, room);
      reasons = wider(reasons, room);
      last = wider(last, room);
      best = wider(best, room);
      scores = wider(scores, room);
      seen = wider(seen, room);
      counted = wider(counted, room + 1);
      trail = wider(trail, room);
      watches.grow(2 * room);
    }
    const from = variables;
    variables = total;
    for (let v = from; v < total; v++) open.add(v);
  }

  const depth = () => depthStart.length;

  function assign(l: Literal, reason: number) {
    const v = l >> 1;
    values[l] = 1;
    values[l ^ 1] = -1;
    depths[v] = depthStart.length;
    reasons[v] = reason;
    trail[trailed++] = l;
    const chosen = reason === NONE && depthStart.length > 0;
    if (!chosen) stats.propagations += 1;
    onlooker?.assigned(l, depthStart.length, chosen);
  }

  function backTo(target: number) {
    if (depth() <= target) return;
    const from = depthStart[target];
    for (let i = trailed - 1; i >= from; i--) {
      const l = trail[i];
      const v = l >> 1;
      values[l] = values[l ^ 1] = 0;
      last[v] = l & 1 ? -1 : 1;
      open.add(v);
    }
    trailed = followed = from;
    depthStart.length = target;
    onlooker?.returned(target);
  }

  /** Keeps the largest attempt without a contradiction. The deepest level is where this one showed itself. */
  function remember() {
    const sound = depthStart[depth() - 1];
    if (!calm || sound <= bestTrail) return;
    bestTrail = sound;
    for (let i = 0; i < sound; i++) best[trail[i] >> 1] = trail[i] & 1 ? -1 : 1;
  }

  function watch(at: number) {
    const { data } = arena;
    const [a, b] = [data[at + HEADER], data[at + HEADER + 1]];
    const address = data[at] === 2 ? ~at : at;
    watches.push(a, b);
    watches.push(a, address);
    watches.push(b, a);
    watches.push(b, address);
  }

  /** Follows everything that comes of the trail. Returns a clause that has become false, or NONE. */
  function follow(): number {
    const { data } = arena;
    while (followed < trailed) {
      const wrong = trail[followed++] ^ 1;
      let begin = watches.start[wrong];
      let end = begin + watches.size[wrong];
      let { pool } = watches;
      let keep = begin;
      let conflict = NONE;
      let i = begin;
      visit: while (i < end) {
        const other = pool[i++];
        const address = pool[i++];
        const known = values[other];
        if (known > 0) {
          pool[keep++] = other;
          pool[keep++] = address;
          continue;
        }
        if (address < 0) {
          pool[keep++] = other;
          pool[keep++] = address;
          if (known < 0) {
            conflict = ~address;
            break;
          }
          assign(other, ~address);
          continue;
        }
        const first = address + HEADER;
        const partner = data[first] ^ data[first + 1] ^ wrong;
        if (partner !== other && values[partner] > 0) {
          pool[keep++] = partner;
          pool[keep++] = address;
          continue;
        }
        const stop = first + data[address];
        for (let k = first + 2; k < stop; k++) {
          const candidate = data[k];
          if (values[candidate] < 0) continue;
          data[first] = partner;
          data[first + 1] = candidate;
          data[k] = wrong;
          watches.push(candidate, partner);
          watches.push(candidate, address);
          if (watches.pool !== pool) {
            // The lists have moved, and this one with them.
            const by = watches.start[wrong] - begin;
            [begin, end, keep, i] = [begin + by, end + by, keep + by, i + by];
            pool = watches.pool;
          }
          continue visit;
        }
        pool[keep++] = partner;
        pool[keep++] = address;
        if (values[partner] < 0) {
          conflict = address;
          break;
        }
        assign(partner, address);
      }
      if (keep < i) {
        while (i < end) pool[keep++] = pool[i++];
        watches.size[wrong] = keep - begin;
      }
      if (conflict !== NONE) return conflict;
    }
    return NONE;
  }

  function raise(v: number) {
    scores[v] += gain;
    if (scores[v] > 1e100) {
      for (let i = 0; i < variables; i++) scores[i] *= 1e-100;
      gain *= 1e-100;
    }
    open.raised(v);
  }

  /** On how many depths the literals lie. The fewer, the sooner the clause will be of use again. */
  function spreadOf(literals: Int32Array, from: number, size: number): number {
    let spread = 0;
    count += 1;
    for (let i = from; i < from + size; i++) {
      const d = depths[literals[i] >> 1];
      if (counted[d] === count) continue;
      counted[d] = count;
      spread += 1;
    }
    return spread;
  }

  /** Whether a literal follows from the other marked ones. Then the clause can do without it. */
  function needless(l: Literal): boolean {
    const undo = marked.length;
    pending.length = 0;
    pending.push(l);
    while (pending.length) {
      const reason = reasons[pending.pop()! >> 1];
      const { data } = arena;
      for (let i = reason + HEADER, stop = i + data[reason]; i < stop; i++) {
        const v = data[i] >> 1;
        if (seen[v] || depths[v] === 0) continue;
        if (reasons[v] === NONE) {
          for (const w of marked.splice(undo)) seen[w] = 0;
          return false;
        }
        seen[v] = 1;
        marked.push(v);
        pending.push(data[i]);
      }
    }
    return true;
  }

  /**
   * Works back from a broken clause to the one literal of this depth through which everything went. What is left is the reason for the
   * contradiction, in `lesson`. Returns the depth to go back to.
   */
  function explain(conflict: number): number {
    const here = depth();
    lesson.size = 0;
    lesson.push(0);
    let paths = 0;
    let at = trailed;
    let clause = conflict;
    let l = -1;
    do {
      const { data } = arena;
      if (arena.isLearned(clause)) {
        const spread = data[clause] > 2 ? spreadOf(data, clause + HEADER, data[clause]) : KEEP;
        if (spread < arena.spreadOf(clause)) arena.spread(clause, spread);
        arena.use(clause, spread <= PROMISING ? 2 : 1);
      }
      for (let i = clause + HEADER, stop = i + data[clause]; i < stop; i++) {
        const q = data[i];
        const v = q >> 1;
        if (q === l || seen[v] || depths[v] === 0) continue;
        seen[v] = 1;
        marked.push(v);
        raise(v);
        if (depths[v] === here) paths += 1;
        else lesson.push(q);
      }
      while (!seen[trail[--at] >> 1]);
      l = trail[at];
      clause = reasons[l >> 1];
      paths -= 1;
    } while (paths > 0);
    const learned = lesson.data;
    learned[0] = l ^ 1;

    let kept = 1;
    for (let i = 1; i < lesson.size; i++) {
      const q = learned[i];
      if (reasons[q >> 1] === NONE || !needless(q)) learned[kept++] = q;
    }
    lesson.size = kept;
    for (const v of marked) seen[v] = 0;
    marked.length = 0;

    if (kept === 1) return 0;
    let deepest = 1;
    for (let i = 2; i < kept; i++) if (depths[learned[i] >> 1] > depths[learned[deepest] >> 1]) deepest = i;
    [learned[1], learned[deepest]] = [learned[deepest], learned[1]];
    return depths[learned[1] >> 1];
  }

  /** Which assumptions cannot stand together, once `l`, the opposite of one of them, has been derived. */
  function blame(l: Literal): Literal[] {
    const guilty = [l ^ 1];
    if (depth() === 0) return guilty;
    seen[l >> 1] = 1;
    for (let i = trailed - 1; i >= depthStart[0]; i--) {
      const v = trail[i] >> 1;
      if (!seen[v]) continue;
      seen[v] = 0;
      if (reasons[v] === NONE) {
        guilty.push(trail[i]);
        continue;
      }
      // The clause also holds the literal that it gave, which has had its turn.
      for (const q of arena.literals(reasons[v])) if (q !== trail[i] && depths[q >> 1] > 0) seen[q >> 1] = 1;
    }
    seen[l >> 1] = 0;
    return guilty;
  }

  function learn() {
    const spread = spreadOf(lesson.data, 0, lesson.size);
    stats.learned += 1;
    proof?.add(lesson.data, lesson.size);
    onlooker?.learned(lesson.data, lesson.size);
    recent += (spread - recent) / 32;
    usual += (spread - usual) / 4096;
    if (stats.conflicts < 4096) usual += (spread - usual) / (stats.conflicts + 1);
    return spread;
  }

  /** Forgets the learned clauses that were of the least use, and all that can never be false again. */
  function tidy() {
    const doubtful: number[] = [];
    const settled = (at: number) => arena.literals(at).some((l) => values[l] > 0 && depths[l >> 1] === 0);
    const holds = (at: number) => {
      const [a, b] = [arena.data[at + HEADER], arena.data[at + HEADER + 1]];
      return (values[a] > 0 && reasons[a >> 1] === at) || (values[b] > 0 && reasons[b >> 1] === at);
    };
    const forget = (at: number) => {
      proof?.remove(arena.literals(at));
      arena.forget(at);
      stats.forgotten += 1;
    };
    for (let i = 0; i < (depthStart[0] ?? trailed); i++) {
      const v = trail[i] >> 1;
      // The clause that settled it may go, so the proof has to say it on its own first.
      if (reasons[v] !== NONE) proof?.add([trail[i]]);
      reasons[v] = NONE;
    }
    arena.each((at) => {
      if (settled(at)) return holds(at) ? undefined : forget(at);
      if (!arena.isLearned(at) || arena.spreadOf(at) <= KEEP || arena.sizeOf(at) === 2) return;
      const used = arena.usedOf(at);
      if (used > 0) arena.use(at, used - 1);
      if (used > (arena.spreadOf(at) <= PROMISING ? 0 : 1) || holds(at)) return;
      doubtful.push(at);
    });
    doubtful.sort((a, b) => arena.spreadOf(b) - arena.spreadOf(a) || arena.sizeOf(b) - arena.sizeOf(a) || a - b);
    for (const at of doubtful.slice(0, doubtful.length >> 1)) forget(at);

    const moved = arena.compact();
    for (let i = depthStart[0] ?? trailed; i < trailed; i++) {
      const v = trail[i] >> 1;
      if (reasons[v] !== NONE) reasons[v] = moved(reasons[v]);
    }
    watches.clear();
    arena.each(watch);
  }

  /** The next variable to settle and which way: the one most often in the way of late. */
  function choose(): Literal {
    for (;;) {
      if (open.size() === 0) return NONE;
      const v = open.take();
      if (values[2 * v] !== 0) continue;
      const way = (calm && best[v]) || last[v] || -1;
      return 2 * v + (way > 0 ? 0 : 1);
    }
  }

  function changeMood() {
    calm = !calm;
    moods += 1;
    if (calm) {
      // The next calm spell starts from the best attempt so far, or from the opposite, or from nothing.
      const turn = (moods >> 1) % 4;
      if (turn & 1) last.set(best);
      else if (turn === 2) for (let v = 0; v < variables; v++) last[v] = -last[v];
      best.fill(0);
    }
    moodEnds = stats.conflicts + MOOD * moods;
    bestTrail = 0;
    restartAt = stats.conflicts + (calm ? 1024 * (patience.next().value as number) : 2);
  }

  const restless = () => stats.conflicts >= restartAt && (calm || recent > 1.1 * usual);

  const finish = (verdict: Verdict): Verdict => {
    searching = false;
    if (verdict === 'possible') model = Uint8Array.from({ length: variables }, (_, v) => (values[2 * v] > 0 ? 1 : 0));
    backTo(0);
    return verdict;
  };

  /** Goes on for so many conflicts at most. *Unknown* means that there is more to do. */
  function search(conflicts: number): Verdict {
    if (broken) return 'impossible';
    const until = stats.conflicts + conflicts;
    for (;;) {
      const conflict = follow();
      if (conflict !== NONE) {
        stats.conflicts += 1;
        if (depth() === 0) {
          proof?.add([], 0);
          broken = true;
          return finish('impossible');
        }
        remember();
        const target = explain(conflict);
        const spread = learn();
        backTo(target);
        const [first] = lesson.data;
        if (lesson.size === 1) assign(first, NONE);
        else {
          const at = arena.add(lesson.data, lesson.size, true, spread);
          arena.use(at, 2);
          watch(at);
          assign(first, at);
        }
        gain /= calm ? 0.98 : 0.93;
        if (stats.conflicts >= until) return 'unknown';
        continue;
      }
      if (stats.conflicts >= moodEnds) changeMood();
      if (stats.conflicts >= nextTidy) {
        tidied += 1;
        nextTidy = stats.conflicts + 2000 + 300 * tidied;
        tidy();
      }
      if (restless() && depth() > assumed.length) {
        stats.restarts += 1;
        restartAt = stats.conflicts + (calm ? 1024 * (patience.next().value as number) : 2);
        backTo(assumed.length);
        continue;
      }
      let next = NONE;
      while (depth() < assumed.length) {
        const wanted = assumed[depth()];
        if (values[wanted] < 0) {
          failed = blame(wanted ^ 1);
          proof?.add(failed.map((l) => l ^ 1));
          return finish('impossible');
        }
        if (values[wanted] === 0) {
          next = wanted;
          break;
        }
        depthStart.push(trailed); // It holds already, and gets a depth of its own so that they can be counted.
      }
      if (next === NONE) next = choose();
      if (next === NONE) return finish('possible');
      stats.decisions += 1;
      depthStart.push(trailed);
      assign(next, NONE);
    }
  }

  return {
    stats,
    variables: () => variables,
    reserve,
    /** Adds a clause. It may name variables that were not there before. */
    add(clause: readonly Literal[]) {
      if (searching) finish('unknown');
      if (broken) return;
      let highest = 0;
      for (const l of clause) highest = Math.max(highest, (l >> 1) + 1);
      reserve(highest);
      const literals = [...new Set(clause)];
      if (literals.some((l) => values[l] > 0 || literals.includes(l ^ 1))) return;
      const left = literals.filter((l) => values[l] === 0);
      if (left.length < clause.length || left.length === 0) proof?.add(left);
      if (left.length === 0) broken = true;
      else if (left.length === 1) {
        assign(left[0], NONE);
        if (follow() !== NONE) {
          broken = true;
          proof?.add([]);
        }
      } else watch(arena.add(left, left.length, false, 0));
    },
    /**
     * Whether everything can hold at once, and these literals too. After `conflicts` contradictions it gives up for now with *unknown*,
     * and the same call goes on from there.
     */
    solve(assumptions: readonly Literal[] = [], conflicts = Infinity): Verdict {
      if (searching && (assumptions.length !== assumed.length || assumptions.some((l, i) => l !== assumed[i]))) finish('unknown');
      if (!searching) {
        for (const l of assumptions) reserve((l >> 1) + 1);
        assumed = [...assumptions];
        failed = [];
        model = null;
        searching = true;
      }
      return search(conflicts);
    },
    /** After *possible*: 1 for each variable that is true. */
    model: () => model,
    /** After *impossible*: the assumptions that cannot hold together. None of them, if nothing can. */
    failed: () => failed,
  };
}
