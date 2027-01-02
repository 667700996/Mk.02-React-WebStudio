/**
 * # What a step did not get past
 *
 * If a step was never taken, then whoever was on the way to it went somewhere else or came no further. Somewhere else means a decision: one of its
 * ways cannot avoid the step, the other can, and only the other was ever taken. No further means that the right way was taken and then left, because
 * something was thrown in there, or because somebody waits there to this day.
 *
 * So two things are kept of a run: which ways were taken at every fork, and where functions were left before they were done. From the step one goes
 * back to the decision that it hangs on. If nobody came to that one either, then to the one before, until there is one that was made.
 */

import { Leaving, Thrown, type Follower, type Frame, type FunctionCode, type Machine } from '../machine/frame.ts';
import { BODIES, NUMBER_OF } from '../machine/steps.ts';
import type { Value } from '../machine/values.ts';
import { shown } from '../trial/shown.ts';
import { regionsOf, type Regions } from '../why/regions.ts';

const { AWAIT, COME_BACK, JUMP, START, TRY, YIELD } = NUMBER_OF;
const PAUSES = new Set([START, YIELD, AWAIT]);

/**
 * `turned`: a decision only went the other way, and not `way`. `thrown`: something was thrown at this step. `waits`: nobody took it up again after
 * this step. `stopped`: the run was over while this was at work.
 */
export type Hurdle = { kind: 'turned'; step: number; way: number } | { kind: 'thrown' | 'waits' | 'stopped'; step: number; text: string };
type Left = Exclude<Hurdle, { kind: 'turned' }> & { /** Which one it was, counted from the beginning. */ number: number };

/** What is kept of a function. */
type Known = {
  regions: Regions;
  visits: Uint32Array;
  /** When each way of a fork was taken last. It is known by the number of the fork times the length, and where it leads. */
  taken: Map<number, number>;
  /** By the step at which the function was left the last time, or something around that step. */
  left: Map<number, Left>;
};

/** Goes along with a run, and looks only at one file. */
export class Ways implements Follower {
  /** The file itself, as a function. */
  root: FunctionCode | null = null;
  private readonly machine: Machine;
  private readonly path: string;
  private readonly known = new Map<Int32Array, Known>();
  /** Who waits, and at which step. */
  private readonly asleep = new Map<Frame, number>();
  /** Whoever caught something may throw it on. Then that is still due to where it came from. */
  private readonly doors = new WeakMap<Frame, { value: unknown; step: number }>();
  /** All frames that something thrown may take away, from the top, each with the step that it was at. */
  private falling: { frames: [Frame, number][]; error: unknown } | null = null;
  private count = 0;
  constructor(machine: Machine, path: string) {
    this.machine = machine;
    this.path = path;
  }

  private of(code: FunctionCode): Known {
    let known = this.known.get(code.words);
    if (!known) this.known.set(code.words, (known = { regions: regionsOf(code), visits: new Uint32Array(code.words.length / 2), taken: new Map(), left: new Map() }));
    return known;
  }
  timesOf = (code: FunctionCode, step: number) => this.of(code).visits[step];
  step(frame: Frame, pc: number) {
    const { code, words } = frame;
    if (code.file.path !== this.path) return BODIES[words[pc]](frame, words[pc + 1]);
    // A module begins before anything in it does.
    this.root ??= code;
    if (this.asleep.size) this.asleep.delete(frame);
    const at = pc >> 1;
    const { visits, regions, taken } = this.of(code);
    visits[at]++;
    BODIES[words[pc]](frame, words[pc + 1]);
    if (regions.isFork(at)) taken.set(at * visits.length + (frame.pc >> 1), this.count++);
    else if (PAUSES.has(words[pc])) this.asleep.set(frame, at);
  }

  begin = () => ({ base: this.machine.top });
  failed(before: object, error: object) {
    const frames: [Frame, number][] = [];
    for (let at = this.machine.top; at && at !== (before as { base: Frame | null }).base; at = at.caller) frames.push([at, (at.pc >> 1) - 1]);
    this.falling = { frames, error };
  }
  caught(frame: Frame) {
    const { frames, error } = this.falling!;
    const step = frames.find(([each]) => each === frame)![1];
    this.fall(frame);
    if (this.doors.get(frame)?.value === valueOf(error)) return;
    this.doors.set(frame, { value: valueOf(error), step });
    this.leave(frame.code, hurdleOf(error, step));
  }
  end() {
    this.fall(null);
  }
  /** Takes away the frames above one. */
  private fall(until: Frame | null) {
    if (!this.falling) return;
    const { frames, error } = this.falling;
    this.falling = null;
    const value = valueOf(error);
    for (const [frame, at] of frames) {
      if (frame === until) break;
      const door = this.doors.get(frame);
      this.leave(frame.code, hurdleOf(error, door && door.value === value ? door.step : at));
    }
  }
  private leave(code: FunctionCode, hurdle: Exclude<Hurdle, { kind: 'turned' }>) {
    if (code.file.path === this.path) this.of(code).left.set(hurdle.step, { ...hurdle, number: this.count++ });
  }
  /** When everything is over, whoever still waits will do so for ever. */
  finish() {
    for (const [{ code }, step] of this.asleep) this.leave(code, { kind: 'waits', step, text: '' });
  }

  entered() {}
  native = (_turn: unknown, _self: unknown, _args: unknown, run: () => Value) => run();
  settled() {}
  waits = () => (run: (value: Value) => void) => run;

  /** What kept a step of a function that was called from being taken. Null if nobody can say. */
  hurdleAt(code: FunctionCode, step: number): Hurdle | null {
    const { regions, visits, taken, left } = this.of(code);
    const { ways } = regions;
    const { words, places } = code;
    const wasTaken = (fork: number, way: number) => taken.has(fork * visits.length + way) || (words[fork * 2] === TRY && visits[way] > 0);
    /** Where to go back to after a part that is run in any case was told by whoever came there. So nothing is decided there. */
    const isDecision = ([fork]: [fork: number, way: number]) => visits[fork] > 0 && words[fork * 2] !== COME_BACK;
    /** Where somebody who came from one step last gave up before he was at another. */
    const leftBetween = (from: number, to: number): Left | null => {
      let latest: Left | null = null;
      const seen = new Set([from]);
      for (const at of seen) {
        if (at === to || at === ways.length) continue;
        const here = left.get(at);
        if (here && here.number >= (latest?.number ?? 0)) latest = here;
        for (const next of ways[at]) seen.add(next);
      }
      return latest;
    };
    /**
     * A decision that went the other way. If that is a loop which was never gone through to its end, then it is not the loop that kept anybody from
     * what comes after it, but whatever led out of it.
     */
    const turnedAt = (fork: number, way: number): Hurdle => {
      const back = way - 1;
      const isLate = back === fork && words[fork * 2 + 1] / 2 < fork;
      const isLoop = isLate || (words[back * 2] === JUMP && words[back * 2 + 1] / 2 <= fork && places[back * 2] <= places[fork * 2]);
      const [from, to] = isLate ? [words[fork * 2 + 1] / 2, fork] : [fork + 1, back];
      let latest: { number: number; hurdle: () => Hurdle } | null = null;
      if (isLoop) {
        const thrown = leftBetween(from, fork);
        if (thrown) latest = { number: thrown.number, hurdle: () => thrown };
        for (const each of regions.decidersOf(fork)) {
          const [inner, on] = each;
          if (inner < from || inner >= to || !isDecision(each)) continue;
          for (const out of ways[inner]) {
            const number = out === on ? undefined : taken.get(inner * visits.length + out);
            if (number !== undefined && number > (latest?.number ?? -1)) latest = { number, hurdle: () => turnedAt(inner, on) };
          }
        }
      }
      return latest?.hurdle() ?? { kind: 'turned', step: fork, way };
    };
    const before = new Set([step]);
    let first = step;
    for (const at of before) {
      first = at;
      const deciders = regions.decidersOf(at);
      for (const [fork, way] of deciders) if (wasTaken(fork, way)) return leftBetween(way, at);
      const turned = deciders.findLast(isDecision);
      if (turned) return turnedAt(...turned);
      for (const [fork, way] of deciders) before.add(words[fork * 2] === COME_BACK ? way - 1 : fork);
      // It is on the way of everybody who comes to the end.
      if (!deciders.length) return leftBetween(0, at);
    }
    // A loop hangs on itself, and the first time everybody comes to it who comes that far.
    return leftBetween(0, first);
  }
}

const valueOf = (error: unknown) => (error instanceof Thrown ? error.value : error);
/** About so many letters of what was thrown are told. */
const ROOM = 200;
/** What was thrown, in words. Null if the run was only broken off. */
export const complaintOf = (error: unknown) => (error instanceof Thrown ? shown(error.value, ROOM) : error instanceof RangeError ? `RangeError: ${error.message}` : null);
function hurdleOf(error: unknown, step: number): Exclude<Hurdle, { kind: 'turned' }> {
  // Nobody throws in a generator that is told to end. It is only not asked again.
  if (error instanceof Leaving) return { kind: 'waits', step, text: '' };
  const text = complaintOf(error);
  return { kind: text === null ? 'stopped' : 'thrown', step, text: text ?? '' };
}
