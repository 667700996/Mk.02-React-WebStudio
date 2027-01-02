/**
 * # A run, kept to be compared
 *
 * The run as it was is written down from the moment at which another one leaves it. Every thing that happens gets a number, and knows which one
 * comes next in the same lane. So whoever compares can go along one lane without meeting what happened in others meanwhile, and can step over a
 * whole branch to where it ends.
 *
 * A value is kept as it is if it can never change. Of everything else only is kept what was in it, as one number.
 */

import type { Frame, FunctionCode, Machine } from '../machine/frame.ts';
import { Obj, type Value } from '../machine/values.ts';
import { Course, MARK, type Lane, type Mark } from './course.ts';
import { createLooks } from './digest.ts';

/** So many things are kept. What comes later is not known. */
const KEPT = 2 ** 21 + 2 ** 20;
const FIRST = 2 ** 14;
/** Something that can change, or be told apart from another with the same in it. */
const THING = -1;

/** A row of whole numbers that grows. */
function createRow() {
  let row = new Int32Array(FIRST);
  return {
    get: (at: number) => row[at],
    set(at: number, value: number) {
      if (at >= row.length) {
        const longer = new Int32Array(Math.max(row.length * 2, at + 1));
        longer.set(row);
        row = longer;
      }
      row[at] = value;
    },
  };
}

/** What is known of a lane: the first and the last thing in it that were kept, and whose code it runs. */
type Kept = { first: number; last: number; code: FunctionCode | null };

export class Track extends Course {
  /** How many things are kept. */
  length = 0;
  private isOn = false;
  /** Whether there was more than could be kept. */
  isFull = false;
  private readonly marks = createRow();
  private readonly places = createRow();
  /** For a fork where it goes on, for a beginning which lane, and for a value its place among the values, or THING. */
  private readonly details = createRow();
  private readonly depths = createRow();
  private readonly nexts = createRow();
  /** For a thing, what was in it. */
  private readonly digests = createRow();
  private readonly looks = createLooks();
  /** For values in the file that is watched: which moment it was. */
  private readonly moments = new Map<number, number>();
  private readonly values: Value[] = [];
  private readonly kept = new Map<number, Kept>();
  /** The last value that was told before that. */
  private last: { frame: Frame; value: Value; moment: number } | null = null;

  constructor(machine: Machine) {
    super(machine);
  }
  /** From here on everything is kept. The first thing is the value that another is about to take the place of, and it is part of no lane. */
  start() {
    this.isOn = true;
    const { frame, value, moment } = this.last!;
    this.note(frame, 0, value, moment);
    this.kept.clear();
  }
  /** Every lane that had begun before, or in which something was kept. */
  open = () => this.kept.keys();

  private keep(lane: Lane, mark: Mark, detail: number) {
    if (this.length === KEPT) {
      this.isFull = true;
      this.isOn = false;
      return this.rest();
    }
    const at = this.length++;
    this.marks.set(at, mark);
    this.places.set(at, lane.at);
    this.details.set(at, detail);
    this.depths.set(at, lane.depth(mark));
    this.nexts.set(at, -1);
    const kept = this.kept.get(lane.id);
    if (kept) {
      this.nexts.set(kept.last, at);
      kept.last = at;
    } else this.kept.set(lane.id, { first: at, last: at, code: lane.code });
  }
  protected happens(lane: Lane, mark: Mark, n: number) {
    if (this.isOn && !lane.isGuest) this.keep(lane, mark, n);
  }
  note(frame: Frame, _place: number, value: Value, moment = -1) {
    if (this.isFull) return;
    if (!this.isOn) return void (this.last = { frame, value, moment });
    if (moment >= 0) this.moments.set(this.length, moment);
    if (value instanceof Obj) this.digests.set(this.length, this.looks.of(value));
    this.keep(frame.mark as Lane, MARK.note, value instanceof Obj ? THING : this.values.push(value) - 1);
  }

  /** The first thing that was kept in a lane. -1 if there is none. */
  firstOf = (lane: number) => this.kept.get(lane)?.first ?? -1;
  codeOf = (lane: number) => this.kept.get(lane)?.code ?? null;
  markAt = (at: number) => this.marks.get(at);
  placeAt = (at: number) => this.places.get(at);
  digestAt = (at: number) => this.digests.get(at);
  detailAt = (at: number) => this.details.get(at);
  /** How deep a place lies after what happened there. */
  depthAt = (at: number) => this.depths.get(at);
  nextAt = (at: number) => this.nexts.get(at);
  momentAt = (at: number) => this.moments.get(at) ?? -1;
  /** Whether it was a thing. If so there is a number for what was in it, and if not the value. */
  isThing = (at: number) => this.details.get(at) === THING;
  valueAt = (at: number) => this.values[this.details.get(at)];
}
