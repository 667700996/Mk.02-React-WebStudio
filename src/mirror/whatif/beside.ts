/**
 * # A run beside another
 *
 * The run that was changed goes along the one that was kept, lane by lane. As long as the same thing stands next in both, they go together, and
 * only the values are compared. If a decision comes out the other way, each goes its own way until that decision rules no longer. Whatever one of
 * them does meanwhile the other did not do. Then both stand at the same place again, and go on together.
 *
 * So it is not guessed what belongs to what, as it would be if two lists of lines were held against each other. Two things belong together if they
 * are the same round of the same loop in the same branch of the same call.
 *
 * It gets less simple when something is thrown, as that leaves everything at once. If both of them throw something in the same `try`, they meet
 * where it is caught, whatever it was. If only one does, they meet when the other is out of there as well.
 */

import type { Frame, FunctionCode, Machine } from '../machine/frame.ts';
import { Obj, type Value } from '../machine/values.ts';
import { Course, ends, MARK, type Lane, type Mark } from './course.ts';
import { createLooks } from './digest.ts';
import type { Track } from './track.ts';

/** How a value of the changed run stands to the one that was. `unknown`: the other run was not followed that far. */
export type Relation = 'same' | 'other' | 'only' | 'unknown';
/** Is told of everything in which the runs are not the same. */
export type Hearer = {
  /** `was`: the number of what stood there, or -1. */
  value(relation: Relation, was: number): void;
  /** Something that was done and is not done any more, by its number, and the code it is part of. */
  missing(at: number, code: FunctionCode): void;
  /** Something was thrown, and if anybody caught it, who did. */
  failed(error: object): void;
  caught(frame: Frame): void;
};

/** Nothing in the other run stands against this, or nobody knows. */
const NONE = -1;
const UNKNOWN = -2;

/** Where the partner of a lane stands. */
type Pair = {
  /** What comes next there, or one of the two above. */
  at: number;
  /** They are apart until both are no deeper than this. */
  apart: number;
  /** Whose lane it is, if it is anybody's. */
  partner: number;
};
/** After so many values that nobody can compare there is nothing more to be found. */
const IN_VAIN = 20_000;
const TOGETHER = Infinity;
const ALONE: Pair = { at: NONE, apart: TOGETHER, partner: NONE };
const LOST: Pair = { at: UNKNOWN, apart: TOGETHER, partner: NONE };

/** Down to which depth everything is left by this. Where something is caught one is still inside of what has failed. */
const leaves = (mark: number, depth: number) => (!ends(mark) ? Infinity : mark === MARK.caught ? depth - 1 : depth);
/** Whether two that are apart down to a depth can meet at this. */
const isMeeting = (mark: number, depth: number, apart: number) => ends(mark) && depth <= (mark === MARK.caught ? apart + 1 : apart);
const isTwin = (one: FunctionCode | null, other: FunctionCode | null) =>
  one?.span.at === other?.span.at && one?.words.length === other?.words.length && one?.file.path === other?.file.path;

export class Beside extends Course {
  private isOn = false;
  private readonly track: Track;
  private readonly hearer: Hearer;
  private readonly pairs = new Map<number, Pair>();
  private readonly looks = createLooks();
  /** Whether something passed for the same although it was too large to be looked at as a whole. */
  isHasty = false;
  private lost = 0;
  /** Whether the other run is known to its end. */
  private readonly isWhole: boolean;
  /** How many lanes had begun when they parted. */
  private shared = 0;

  constructor(machine: Machine, track: Track, isWhole: boolean, hearer: Hearer) {
    super(machine);
    this.track = track;
    this.isWhole = isWhole;
    this.hearer = hearer;
  }
  /** `frame`: in which something takes the place of the value that was told last. In the other run that is the first thing that was kept. */
  start(frame: Frame) {
    (frame.mark as Lane).latest = 0;
    this.isOn = true;
    this.shared = this.lanes;
  }
  failed(before: object, error: object) {
    this.hearer.failed(error);
    super.failed(before, error);
  }
  caught(frame: Frame) {
    this.hearer.caught(frame);
    super.caught(frame);
  }
  /** The changed run has come to its end. Whatever is left in the other one was not done. */
  finish() {
    for (const lane of this.track.open()) if (lane < this.shared && !this.pairs.has(lane)) this.pairs.set(lane, this.with(lane));
    for (const { partner, at } of this.pairs.values()) this.miss(partner, at, NONE);
  }

  /** What comes after the last thing that was kept in a lane is not known, unless the run was kept to its end. */
  private known = (at: number) => (at < 0 && !this.isWhole ? UNKNOWN : at);
  private with = (partner: number): Pair => ({ at: this.known(this.track.firstOf(partner)), apart: TOGETHER, partner });
  private pairOf(lane: Lane): Pair {
    let pair = this.pairs.get(lane.id);
    // Until they parted both had begun the same lanes.
    if (!pair) this.pairs.set(lane.id, (pair = this.with(lane.id)));
    return pair;
  }

  protected happens(lane: Lane, mark: Mark, n: number, other?: Lane) {
    if (!this.isOn) return;
    const { track } = this;
    const pair = lane.isGuest ? ALONE : this.pairOf(lane);
    const at = this.together(pair, lane, mark, n);
    if (mark === MARK.fork && at >= 0 && track.detailAt(at) !== n) this.part(pair, lane.depth(mark) - 1);
    if (!other) return;
    if (at < 0) return void this.pairs.set(other.id, at === NONE ? ALONE : LOST);
    const partner = track.detailAt(at);
    const isSame = track.firstOf(partner) < 0 || isTwin(track.codeOf(partner), other.code);
    if (!isSame) this.miss(partner, track.firstOf(partner), NONE);
    this.pairs.set(other.id, isSame ? this.with(partner) : ALONE);
  }

  /** Takes the next thing out of the partner's lane if it is this one, and says which it was. */
  private together(pair: Pair, lane: Lane, mark: Mark, n: number): number {
    const { track } = this;
    const depth = lane.depth(mark);
    if (pair.apart !== TOGETHER && !isMeeting(mark, depth, pair.apart)) return NONE;
    for (;;) {
      const { at } = pair;
      if (at < 0) return at;
      const was = track.markAt(at);
      if (was === mark && this.isSamePlace(at, lane, mark, n)) {
        pair.apart = TOGETHER;
        pair.at = this.known(track.nextAt(at));
        return at;
      }
      // A step that calls may call more often in one of them.
      if (mark === MARK.call || mark === MARK.job) return NONE;
      if (was === MARK.call || was === MARK.job) {
        this.miss(pair.partner, at, track.nextAt(at));
        pair.at = this.known(track.nextAt(at));
        continue;
      }
      if (mark === MARK.caught) {
        const door = this.doorFrom(at, depth, n);
        if (door < 0) return this.part(pair, depth - 1), NONE;
        this.miss(pair.partner, at, door);
        pair.at = door;
        continue;
      }
      const wasDepth = track.depthAt(at);
      // The other one waits where it has caught something until this one comes there as well, or is out of there.
      if (was === MARK.caught && !(ends(mark) && depth < wasDepth)) {
        pair.apart = wasDepth - 1;
        return NONE;
      }
      const left = Math.min(leaves(mark, depth), leaves(was, wasDepth));
      this.part(pair, left === Infinity ? depth - 1 : left);
      if (!isMeeting(mark, depth, pair.apart)) return NONE;
    }
  }
  /** Where the partner comes to the same `catch` without having left what is around it. */
  private doorFrom(from: number, depth: number, n: number): number {
    const { track } = this;
    for (let at = from; at >= 0; at = track.nextAt(at)) {
      const mark = track.markAt(at);
      if (!ends(mark)) continue;
      if (track.depthAt(at) < depth) return NONE;
      if (mark === MARK.caught && track.depthAt(at) === depth && track.detailAt(at) === n) return at;
    }
    return NONE;
  }
  private isSamePlace(at: number, lane: Lane, mark: Mark, n: number): boolean {
    const { track } = this;
    if (mark === MARK.end) return true;
    if (mark === MARK.met) return track.depthAt(at) === lane.depth(mark);
    return mark === MARK.caught ? track.detailAt(at) === n : track.placeAt(at) === lane.at;
  }

  /** From here on they are apart, until both are no deeper than `depth`. The partner goes there at once. */
  private part(pair: Pair, depth: number) {
    const { track } = this;
    let { at } = pair;
    while (at >= 0 && !(ends(track.markAt(at)) && track.depthAt(at) <= depth)) at = track.nextAt(at);
    this.miss(pair.partner, pair.at, at);
    pair.at = this.known(at);
    pair.apart = depth;
  }
  /** Tells of everything in a lane from one place up to another, and of what was called there. */
  private miss(lane: number, from: number, until: number) {
    const { track } = this;
    const waiting: [lane: number, from: number, until: number][] = [[lane, from, until]];
    while (waiting.length) {
      const [own, first, last] = waiting.pop()!;
      for (let at = first; at >= 0 && at !== last; at = track.nextAt(at)) {
        const mark = track.markAt(at);
        const inner = track.detailAt(at);
        if (mark === MARK.note) this.hearer.missing(at, track.codeOf(own)!);
        else if (mark === MARK.call || mark === MARK.job) waiting.push([inner, track.firstOf(inner), NONE]);
      }
    }
  }

  note(frame: Frame, _place: number, value: Value) {
    if (this.isResting) return this.hearer.value('unknown', UNKNOWN);
    if (!this.isOn) return;
    const lane = frame.mark as Lane;
    // What took the place of a value stands against that one.
    const at = lane.isGuest ? lane.latest : (lane.latest = this.together(this.pairOf(lane), lane, MARK.note, 0));
    this.hearer.value(at === UNKNOWN ? 'unknown' : at === NONE ? 'only' : this.isSame(at, value) ? 'same' : 'other', at);
    if (at === UNKNOWN && ++this.lost > IN_VAIN) this.rest();
  }
  /** Whether it is the same value, or there is the same in it. */
  private isSame(at: number, value: Value): boolean {
    const { track, looks } = this;
    if (value instanceof Obj || track.isThing(at)) {
      const isLike = value instanceof Obj && track.isThing(at) && looks.isLike(value, track.digestAt(at));
      this.isHasty ||= isLike && looks.wasCut;
      return isLike;
    }
    const before = track.valueAt(at);
    // Each run makes its own symbols.
    return Object.is(before, value) || (typeof before === 'symbol' && typeof value === 'symbol' && before.description === value.description);
  }
}
