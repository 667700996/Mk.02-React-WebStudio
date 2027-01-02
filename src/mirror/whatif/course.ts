/**
 * # The course of a run
 *
 * Two runs can only be held against each other if it is known where in the program each of them is. The number of steps does not tell that, for
 * one extra round of a loop moves everything after it. What tells it is how the steps lie in each other: this is the third round of that loop,
 * in the branch of this `if`, in the call that was made there.
 *
 * So every call has a lane of its own. Along the lane stand the things that happen in it: a decision, a value, a call that begins another lane,
 * something that is put off until later, and the end of what a decision ruled over. A decision rules until its two ways meet again, and how many
 * of them rule at a place is how deep that place lies. Whoever waits goes on in the same lane later. What is done for somebody who waited, or when
 * a clock has run down, begins where that was asked for, not where it happens to be done.
 */

import { Leaving, Thrown, type Follower, type Frame, type FunctionCode, type Machine } from '../machine/frame.ts';
import { BODIES, NUMBER_OF } from '../machine/steps.ts';
import type { Value } from '../machine/values.ts';
import { regionsOf } from '../why/regions.ts';

/** What can stand in a lane. The last three end something that was begun there, be it only the lane. */
export const MARK = { fork: 0, note: 1, call: 2, job: 3, met: 4, caught: 5, end: 6 } as const;
export type Mark = (typeof MARK)[keyof typeof MARK];
export const ends = (mark: number) => mark >= MARK.met;

/** What is to be done at a step, apart from taking it. */
const ROAD = { meets: 1, forks: 2, tries: 4, isDone: 8, returns: 16, guest: 32 } as const;
/** Ends where nobody comes together again, because whatever fails in it is thrown on. */
const NOWHERE = -1;

type Roads = { roads: Uint8Array; /** Where the two ways of a fork meet again, by the number of its step. */ meets: Int32Array };
const known = new WeakMap<Int32Array, Roads>();
function roadsOf(code: FunctionCode): Roads {
  const found = known.get(code.words);
  if (found) return found;
  const { words, guest } = code;
  const regions = regionsOf(code);
  const roads = new Uint8Array(words.length / 2 + 1);
  for (let at = 0; at < words.length / 2; at++) {
    const step = words[at * 2];
    if (guest && at * 2 >= guest.from && at * 2 < guest.end.at) roads[at] |= ROAD.guest;
    else if (step === NUMBER_OF.TRY || step === NUMBER_OF.TRY_ALWAYS) roads[at] |= ROAD.tries;
    else if (step === NUMBER_OF.END_TRY) roads[at] |= ROAD.isDone;
    else if (step === NUMBER_OF.RETURN) roads[at] |= ROAD.returns;
    else if (regions.isFork(at)) roads[at] |= ROAD.forks;
    if (roads[at] & (ROAD.forks | ROAD.tries)) roads[regions.ends[at] / 2] |= ROAD.meets;
  }
  const made = { roads, meets: regions.ends };
  known.set(words, made);
  return made;
}

/** One call, or one thing that was put off. */
export class Lane {
  readonly id: number;
  /** Null for what was put off, and for what stands outside of everything. */
  readonly code: FunctionCode | null;
  /** The decisions that rule here: the step of each, and the place where its ways meet again. */
  readonly rulers: number[] = [];
  readonly ends: number[] = [];
  /** How many of them there were at each `try` that is open, with that one. */
  readonly tries: number[] = [];
  readonly roads: Uint8Array | null;
  readonly meets: Int32Array | null;
  /** The step at work. */
  at = 0;
  /** For whoever compares: what the last value that was told here stood against. */
  latest = -1;
  constructor(id: number, code: FunctionCode | null) {
    this.id = id;
    this.code = code;
    const both = code && roadsOf(code);
    this.roads = both && both.roads;
    this.meets = both && both.meets;
  }
  /** How deep a place lies after this has happened there. Below 0 is outside of the lane. */
  depth = (mark: Mark) => (mark === MARK.end ? -1 : this.rulers.length);
  /** From here on nothing rules but the first few of them. */
  leaveAt(height: number) {
    this.rulers.length = this.ends.length = height;
  }
  /** Which of them a step is that rules already. In a `try` nobody speaks for what is around it. */
  find = (step: number) => this.rulers.indexOf(step, this.tries.at(-1) ?? 0);
  /** Whether what runs now took the place of something else. */
  get isGuest() {
    return this.roads !== null && (this.roads[this.at >> 1] & ROAD.guest) !== 0;
  }
}

export abstract class Course implements Follower {
  protected readonly machine: Machine;
  /** How many lanes there are by now. */
  protected lanes = 0;
  /** Where something begins while no function is at work. */
  private outside: Lane;
  /** The first of the frames that something thrown takes away. */
  private falling: Frame | null = null;

  constructor(machine: Machine) {
    this.machine = machine;
    this.outside = new Lane(this.lanes++, null);
    const { jobs } = machine;
    const { add, later } = jobs;
    jobs.add = (job) => add(this.putOff(job));
    jobs.later = (pause, job) => later(pause, this.putOff(job));
  }

  /** From here on nobody looks any more. The run only has to come to its end. */
  protected isResting = false;
  protected rest() {
    this.isResting = true;
  }

  /** Something stands next in a lane. `n`: where a fork goes on, or the number of the lane that begins, which is `other`. */
  protected abstract happens(lane: Lane, mark: Mark, n: number, other?: Lane): void;
  /** A value is told. */
  abstract note(frame: Frame, place: number, value: Value): void;

  private begins(mark: Mark, code: FunctionCode | null, from: Frame | null = this.machine.top): Lane {
    const made = new Lane(this.lanes++, code);
    this.happens(from ? (from.mark as Lane) : this.outside, mark, made.id, made);
    return made;
  }
  private putOff(job: () => void): () => void {
    if (this.isResting) return job;
    const lane = this.begins(MARK.job, null);
    return () => this.within(lane, job);
  }
  private within(lane: Lane, run: () => void) {
    const before = this.outside;
    this.outside = lane;
    try {
      run();
    } finally {
      this.outside = before;
    }
  }

  step(frame: Frame, pc: number) {
    if (this.isResting) return BODIES[frame.words[pc]](frame, frame.words[pc + 1]);
    const lane = frame.mark as Lane;
    const road = lane.roads![pc >> 1];
    // First of all the place, or what ends here would pass for a part of the step before.
    lane.at = pc;
    if (road & ROAD.meets) this.meet(lane, lane.ends.indexOf(pc), MARK.met);
    BODIES[frame.words[pc]](frame, frame.words[pc + 1]);
    if (road & ROAD.forks) {
      this.rule(lane, pc, lane.meets![pc >> 1]);
      this.happens(lane, MARK.fork, frame.pc);
    } else if (road & ROAD.tries) {
      this.rule(lane, pc, frame.words[pc] === NUMBER_OF.TRY ? lane.meets![pc >> 1] : NOWHERE);
      lane.tries.push(lane.rulers.length);
    } else if (road & ROAD.isDone) {
      const height = lane.tries.pop()!;
      // If something is always done, what comes after it is ruled by nothing that was in there.
      if (lane.ends[height - 1] === NOWHERE) this.meet(lane, height - 1, MARK.met);
    } else if (road & ROAD.returns) this.meet(lane, 0, MARK.end);
  }
  private rule(lane: Lane, step: number, end: number) {
    // In the next round of a loop it is the same question as in the last, and whatever lay in that round is over.
    const before = lane.find(step);
    if (before >= 0) return this.meet(lane, before + 1, MARK.met);
    lane.rulers.push(step);
    lane.ends.push(end);
  }
  /** Ends what the decision in this place ruled over, with all in it. */
  private meet(lane: Lane, at: number, mark: Mark) {
    if (at < 0) return;
    lane.leaveAt(at);
    this.happens(lane, mark, 0);
  }

  entered(frame: Frame, caller: Frame | null) {
    if (this.isResting) return;
    // One that was only asleep has its lane already.
    frame.mark ??= this.begins(MARK.call, frame.code, caller);
  }
  native = (_turn: unknown, _self: unknown, _args: unknown, run: () => Value): Value => run();
  begin = () => this;
  end() {
    this.fall(this.machine.top);
  }
  failed(_: object, error: object) {
    if (this.isResting) return;
    // If the steps are used up nothing is thrown. The run is broken off, and nobody knows how it would have gone on.
    if (error instanceof Thrown || error instanceof Leaving || error instanceof RangeError) this.falling = this.machine.top;
  }
  /** Takes away the frames above one. */
  private fall(until: Frame | null) {
    for (let at = this.falling; at && at !== until; at = at.caller) this.meet(at.mark as Lane, 0, MARK.end);
    this.falling = null;
  }
  caught(frame: Frame) {
    if (this.isResting) return;
    this.fall(frame);
    const lane = frame.mark as Lane;
    const open = frame.handlers.length;
    lane.leaveAt(lane.tries[open]);
    lane.tries.length = open;
    this.happens(lane, MARK.caught, frame.pc);
  }
  settled() {}
  waits() {
    if (this.isResting) return (run: (value: Value) => void) => run;
    const lane = this.begins(MARK.job, null);
    return (run: (value: Value) => void) => (value: Value) => this.within(lane, () => run(value));
  }
}
