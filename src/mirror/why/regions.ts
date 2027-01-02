/**
 * # How far a decision reaches
 *
 * A step that may go two ways decides what runs next, but not for ever. Sooner or later both ways come together again, and from there on
 * it makes no difference which one was taken. That place ends its region, and whatever runs before it runs because of the decision.
 *
 * It is the first place that no way to the end of the function can avoid. Turned round, that is a question with a well-known answer: seen
 * from the end, which places does one have to pass to get here? They form a tree, and the next one up is the place that is looked for.
 */

import type { FunctionCode } from '../machine/frame.ts';
import { NUMBER_OF, type Step } from '../machine/steps.ts';

const numbers = (...steps: Step[]) => new Set(steps.map((step) => NUMBER_OF[step]));
/** These go on, or to the place behind them. */
const FORKS = numbers(
  'JUMP_IF', 'JUMP_UNLESS', 'OR', 'AND', 'IF_NONE', 'IF_MISSING', 'SKIP', 'SKIP_CALL', 'CASE', 'STEP', 'UNPACK', 'ASK_TO_CLOSE',
  'ASK_TO_CLOSE_THROWN', 'UNLESS_ENDED', 'TAKE_LATER', 'HAND_ON', 'TRY', 'TRY_ALWAYS',
);
const TRIES = numbers('TRY', 'TRY_ALWAYS');
/** Whatever comes to the handler of this one is thrown on, when that has tidied up. */
const { TRY_ALWAYS } = NUMBER_OF;
/** After these something is thrown in any case. */
const THROWS = numbers('THROW', 'THROW_ON', 'CLOSE_AND_THROW', 'IS_FIXED', 'LEAVE');
const { JUMP, VISIT, COME_BACK, END_TRY, RETURN } = NUMBER_OF;

/** Where each step may lead, by its number in the row. The end of the function is the number behind the last one. */
export function waysOf({ words }: Pick<FunctionCode, 'words'>): number[][] {
  const end = words.length / 2;
  const ways: number[][] = Array.from({ length: end }, () => []);
  /** Which handlers are open at a step, the innermost last. The compiler writes them like brackets, so it is the same by every way. */
  const open: (readonly number[] | undefined)[] = new Array(end);

  const follow = (from: number, handlers: readonly number[]) => {
    const waiting: [number, readonly number[]][] = [[from, handlers]];
    while (waiting.length) {
      const [at, held] = waiting.pop()!;
      if (open[at]) continue;
      open[at] = held;
      const [step, to] = [words[at * 2], words[at * 2 + 1] / 2];
      const go = (next: number, now = held) => {
        ways[at].push(next);
        if (next < end) waiting.push([next, now]);
      };
      if (step === JUMP) go(to);
      else if (step === RETURN) go(end);
      else if (THROWS.has(step)) go(held.at(-1) ?? end, held.slice(0, -1));
      else if (TRIES.has(step)) {
        go(at + 1, [...held, to]);
        // That something fails on the way is not decided by anything here. If it does, all that follows is due to that.
        if (step === TRY_ALWAYS) waiting.push([to, held]);
        else go(to);
      } else if (step === VISIT) {
        // What is visited comes back to the next step. Until it is known from where it does, that is as good as going there.
        go(to);
        waiting.push([at + 1, held]);
      } else if (FORKS.has(step)) {
        go(at + 1);
        go(to);
      } else if (step !== COME_BACK) go(at + 1, step === END_TRY ? held.slice(0, -1) : held);
    }
  };
  follow(0, []);

  // Each visit comes back from wherever the part that it visits ends. Visits inside that part are stepped over.
  const isMet = new Uint8Array(end + 1);
  for (const waiting = [0]; waiting.length;) {
    const at = waiting.pop()!;
    if (isMet[at]++) continue;
    if (at < end) waiting.push(...ways[at], ...(words[at * 2] === VISIT ? [at + 1] : []));
  }
  for (let at = 0; at < end; at++) {
    if (words[at * 2] !== VISIT || !isMet[at]) continue;
    const seen = new Set<number>();
    const waiting = [words[at * 2 + 1] / 2];
    while (waiting.length) {
      const here = waiting.pop()!;
      if (here === end || seen.has(here)) continue;
      seen.add(here);
      if (words[here * 2] === COME_BACK) ways[here].push(at + 1);
      else waiting.push(...(words[here * 2] === VISIT ? [here + 1] : ways[here]));
    }
  }
  return ways;
}

/** For each step, the first one that no way from it to the end can avoid. Where there is no way to the end, that is the end. */
export function meetings(ways: readonly (readonly number[])[]): Int32Array {
  const end = ways.length;
  const back: number[][] = Array.from({ length: end + 1 }, () => []);
  ways.forEach((each, from) => each.forEach((to) => back[to].push(from)));

  /** All steps from which the end can be reached, those that are nearest to it last. */
  const order: number[] = [];
  const rank = new Int32Array(end + 1).fill(-1);
  {
    const path: [number, number][] = [[end, 0]];
    rank[end] = 0;
    while (path.length) {
      const top = path[path.length - 1];
      const next = back[top[0]][top[1]++];
      if (next === undefined) {
        order.push(top[0]);
        path.pop();
      } else if (rank[next] < 0) {
        rank[next] = 0;
        path.push([next, 0]);
      }
    }
    order.forEach((each, i) => void (rank[each] = i));
  }

  const meets = new Int32Array(end + 1).fill(-1);
  meets[end] = end;
  /** Where two ways up the tree come together. */
  const join = (one: number, other: number) => {
    while (one !== other) {
      while (rank[one] < rank[other]) one = meets[one];
      while (rank[other] < rank[one]) other = meets[other];
    }
    return one;
  };
  for (let isDone = false; !isDone;) {
    isDone = true;
    for (let i = order.length - 2; i >= 0; i--) {
      const at = order[i];
      let found = -1;
      for (const next of ways[at]) if (meets[next] >= 0) found = found < 0 ? next : join(found, next);
      if (found === meets[at]) continue;
      meets[at] = found;
      isDone = false;
    }
  }
  return meets.subarray(0, end).map((each) => (each < 0 ? end : each));
}

/** What gives something to a variable, and what is read from a slot. A cell may be read by any function that holds it. */
const GIVES = numbers('SET_SLOT', 'SET_CELL', 'SET_FREE');
const LOOKS = numbers('GET_SLOT', 'SHARE');
const { SET_SLOT, CLEAR_SLOT } = NUMBER_OF;

/** What is known about a function without running it. */
export class Regions {
  /** Where the region ends that a step begins, as a place in the row of the function. */
  readonly ends: Int32Array;
  /** Where each step may lead, by their numbers in the row. */
  readonly ways: readonly (readonly number[])[];
  private readonly meets: Int32Array;
  private readonly words: Int32Array;
  private readonly hasHandlers: boolean;
  private readonly found: (readonly number[] | undefined)[] = [];
  constructor(code: FunctionCode) {
    this.words = code.words;
    this.ways = waysOf(code);
    this.meets = meetings(this.ways);
    this.ends = this.meets.map((each, at) => (this.words[at * 2] === TRY_ALWAYS ? this.words.length : each * 2));
    this.hasHandlers = this.ways.some((_, at) => TRIES.has(this.words[at * 2]));
  }

  /** Whether there is more than one way to go on. */
  isFork = (at: number): boolean => this.ways[at].length > 1;

  /** The decisions of which one way leads to a step for sure and another may not, each with the first step of that way. */
  decidersOf(step: number): [fork: number, way: number][] {
    const { ways, meets } = this;
    return ways.flatMap((each, fork) => (each.length < 2 ? [] : each.flatMap((way): [number, number][] => {
      let at = way;
      while (at !== step && at !== meets[fork] && at < ways.length) at = meets[at];
      return at === step && at !== meets[fork] ? [[fork, way]] : [];
    })));
  }

  /**
   * The variables that some way through the region of a step gives a value to, each as the place of one step that does. Whichever of them
   * was given nothing in there has its old value because of that step.
   */
  givenFrom(at: number): readonly number[] {
    return (this.found[at] ??= this.givers(at, this.ends[at] / 2));
  }
  private givers(from: number, until: number): readonly number[] {
    const { words } = this;
    const found = new Map<string, number>();
    this.walk(from, (at) => {
      if (at === until) return false;
      if (GIVES.has(words[at * 2])) found.set(`${words[at * 2]} ${words[at * 2 + 1]}`, at * 2);
      return true;
    });
    return [...found.values()].filter((at) => words[at] !== SET_SLOT || this.isRead(until, words[at + 1]));
  }
  /** Whether anybody looks at a slot after a place, before it gets something else. An error could lead to any handler, so then it is not asked. */
  private isRead(from: number, slot: number): boolean {
    if (this.hasHandlers) return true;
    const { words } = this;
    let isRead = false;
    this.walk(from, (at) => {
      const isIt = words[at * 2 + 1] === slot;
      isRead ||= isIt && LOOKS.has(words[at * 2]);
      return !isRead && !(isIt && (words[at * 2] === SET_SLOT || words[at * 2] === CLEAR_SLOT));
    });
    return isRead;
  }
  /** Visits each step once that can be reached, and goes on from those for which `visit` says so. */
  private walk(from: number, visit: (at: number) => boolean) {
    const seen = new Set<number>();
    const waiting = [from];
    while (waiting.length) {
      const at = waiting.pop()!;
      if (at === this.ways.length || seen.has(at)) continue;
      seen.add(at);
      if (visit(at)) waiting.push(...this.ways[at]);
    }
  }
}

const known = new WeakMap<Int32Array, Regions>();
export function regionsOf(code: FunctionCode): Regions {
  let found = known.get(code.words);
  if (!found) known.set(code.words, (found = new Regions(code)));
  return found;
}
