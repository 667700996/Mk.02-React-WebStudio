/**
 * # The books of a run
 *
 * For every value the number of the event that made it is kept: for each place on the stack, each variable and each place in an object.
 * Here is what all those need who change these numbers, and how one function comes to run because of another. What a step does to them is
 * said in `rules.ts`, and what a built-in function does in `library.ts`.
 */

import { BODIES, NUMBER_OF } from '../machine/steps.ts';
import type { Follower, Frame, FunctionCode, Machine, StepBody } from '../machine/frame.ts';
import { Cell, Func, isCallable, List, Native, Obj, type Value } from '../machine/values.ts';
import { eachIn, eachWriter, idsOf, isThing, keepWhole, markNew, markOf, ownOf, partOf, wholeOf, writeAll, writePlace } from './marks.ts';
import { regionsOf, type Regions } from './regions.ts';
import { KIND, type Kind, type Trail } from './trail.ts';

/** What is known about a function at work: the same as its frame holds, but events instead of values. */
export class Shadow {
  readonly stack: number[] = [];
  readonly slots: number[];
  readonly args: number[];
  /** Where its places begin among those of all functions. */
  readonly base: number;
  readonly regions: Regions;
  /** The event of its call. */
  readonly call: number;
  /** The decisions that reach to here, each with the place where it ends and how high the stack was. */
  readonly under: number[] = [];
  readonly until: number[] = [];
  readonly heights: number[] = [];
  /** All decisions with such an end, as the step and the event. Those of each region begin at `first`. Most ends are met by only one. */
  readonly forks: { at: number; id: number }[] = [];
  readonly first: number[] = [];
  /** How many of them there were when each open `try` began, and the place of that. */
  readonly tries: { under: number; at: number }[] = [];
  /** The innermost of them, or the call. */
  control: number;
  /** Where that ends. */
  next = -1;
  /** Whatever is newer than this was made under the same decision. */
  since: number;
  /** The place of the step at work, and what it works on, for a function that it may call. */
  here = 0;
  one = 0;
  other = 0;
  /** The value that was noted last, for which expression, whether it was worked out there, and at which moment of the watched file, if it was there. */
  noted = { id: 0, place: 0, isHere: false, moment: -1 };
  /** The event of what it waits for. */
  wait = 0;
  /** Which of its arguments whoever calls has only counted. */
  counted = -1;

  constructor(frame: Frame, base: number, call: number, args: number[]) {
    this.slots = new Array(frame.slots.length).fill(0);
    this.args = args;
    this.base = base;
    this.regions = regionsOf(frame.code);
    this.call = this.control = this.since = call;
  }
}
export const shadowOf = (frame: Frame) => frame.mark as Shadow;

type Place = { here: number; control: number };
/** A built-in function at work: what it was given, as values and as events, and how much had come back before. */
type Given = { values: Value[]; ids: number[] };
/** `heard`: how many of those that came back are in `sum`, which stands for all of them and for what it was given. */
type Asked = Given & { from: number; heard: number; sum: number; /** The promises that it waits for, in their order. */ waits: Obj[]; /** For a function with its first arguments fixed by `bind`: where these are from. */ bound: readonly number[] | null };

/** `length`: how long the list was before. `came`: what the functions said that were asked on the way. `id`: the event of the answer. `kept`: an event for
 * something that was put where it is by this call. */
export type Done = { tracer: Ledger; self: Value; asked: { values: Value[]; ids: number[] }; result: Value; id: number; length: number; came: readonly number[]; kept: (id: number) => number };
export type Effect = {
  /** Does not look at all that is in there. */
  isLight?: boolean;
  /** Which of the things that it is given only say where. */
  places?: readonly number[];
  /** Looks at what is in the things that are in there. */
  isDeep?: boolean;
  /** Gives out how many there are, or changes that, so how many there were before counts. */
  isCounting?: boolean;
  /** What it is given is only put there. The answer would be the same with anything else. */
  isBlind?: boolean;
  /** The same for some of these things. */
  puts?: readonly number[];
  /**
   * What has to be done to the marks. May give out the event behind the answer, if only one of all these things was given out. It is less than
   * 0 if the answer was only a part of what came from there.
   */
  after?: (done: Done) => number | void;
};

/** It calls a function, and what that says is the answer. */
export const handsOver: Effect = { isLight: true, after: ({ came }) => came[came.length - 1] };

/** What a step does to the events. It lets the step itself `run` at the right moment. */
export type Rule = (ledger: Ledger, mark: Shadow, frame: Frame, n: number, run: StepBody) => void;

export class Ledger implements Follower {
  readonly trail: Trail;
  readonly machine: Machine;
  /** What came back from functions of the program since the step began that is at work. */
  readonly came: number[] = [];
  /** What each of these was. */
  private readonly brought: Value[] = [];
  /** A call that is about to lay a frame on top. */
  coming: { code: FunctionCode; id: number; self: number; args: number[] } | null = null;
  /** The built-in function or the promise because of which the next function is called. 0 if it is a step that calls it. */
  around = 0;
  asked: Asked | null = null;
  returned = 0;
  /** What was thrown last. */
  thrown = 0;
  /** What a promise hands to those who waited for it, until the first of them takes it. */
  private carried: { value: Value; id: number } | null = null;
  /** What each promise waits for that a built-in function has made out of others. */
  private readonly bound = new WeakMap<Obj, readonly Obj[]>();
  /** Whether it is still on its way to whoever hears that a step failed. */
  private isThrowing = false;
  /** The event of everything thrown. A built-in function may keep one until another has come and gone. */
  private readonly throwers = new WeakMap<object, number>();
  /** The value that an iterator gave out just now, where more is known about it than that the iterator gave it. */
  found = 0;
  private readonly rules: readonly Rule[];
  private readonly library: ReadonlyMap<Obj, Effect>;
  private readonly codes: { base: number; code: FunctionCode }[] = [];
  private readonly bases = new Map<FunctionCode, number>();
  private size = 1;

  constructor(machine: Machine, rules: readonly Rule[], library: ReadonlyMap<Obj, Effect>, trail: Trail) {
    this.machine = machine;
    this.trail = trail;
    this.rules = rules;
    this.library = library;
    // Whatever is put off runs because of whoever put it off.
    const { jobs } = machine;
    const { add, later } = jobs;
    const because = (job: () => void) => {
      const cause = this.cause();
      return () => {
        const from = this.came.length;
        this.begins(cause);
        job();
        this.around = 0;
        this.came.length = from;
      };
    };
    jobs.add = (job) => add(because(job));
    jobs.later = (pause, job) => later(pause, because(job));
  }

  /** The function and the step that a place belongs to. */
  placeOf(place: number): { code: FunctionCode; step: number } | null {
    let [low, high] = [0, this.codes.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.codes[middle].base <= place) low = middle;
      else high = middle - 1;
    }
    return place > 0 && this.codes.length ? { code: this.codes[low].code, step: place - this.codes[low].base } : null;
  }
  private baseOf(code: FunctionCode): number {
    let base = this.bases.get(code);
    if (base === undefined) {
      base = this.size;
      this.size += code.words.length / 2;
      this.bases.set(code, base);
      this.codes.push({ base, code });
    }
    return base;
  }

  step(frame: Frame, pc: number) {
    const mark = shadowOf(frame);
    if (mark.next === pc) this.meet(mark, frame, pc);
    mark.here = mark.base + (pc >> 1);
    mark.one = mark.other = 0;
    const step = frame.words[pc];
    this.rules[step](this, mark, frame, frame.words[pc + 1], BODIES[step]);
  }

  event(mark: Place, kind: Kind = KIND.made): number {
    return this.trail.add(kind, mark.here, mark.control);
  }
  /** A function came back with a value, and whoever called it is still in the middle of a step. */
  comes(id: number, value: Value) {
    this.brought[this.came.length] = value;
    this.came.push(id);
  }
  results = (from: number): readonly Value[] => this.brought.slice(from, this.came.length);
  /** For those that ask one getter after the other: gives the event of what was said next, if it was this. 0 if nobody said it. */
  answersSince(from: number): (value: Value) => number {
    const [ids, said] = [this.came.slice(from), this.results(from)];
    let at = 0;
    return (value) => {
      const found = said.findIndex((each, i) => i >= at && Object.is(each, value));
      if (found < 0) return 0;
      at = found + 1;
      return ids[found];
    };
  }
  /** What is in the objects that came back since then, for whoever takes something out of them. */
  opened(from: number, mark: Place | null, isDeep = false): number[] {
    // An iterator has nothing in it. What it gives out comes back by itself.
    return this.results(from).filter((value): value is Obj => isThing(value) && !markOf(value).behind).map((value) => this.whole(mark ?? { here: 0, control: 0 }, value, isDeep ? new Set() : undefined));
  }
  /** Something begins because of this. What came back or was thrown before has nothing to do with it. */
  private begins(because: number) {
    this.around = because;
    this.returned = 0;
    if (!this.isThrowing) this.thrown = 0;
  }
  /** Why something is put off or a promise settled just now. */
  private cause(): number {
    if (this.asked) return this.heard();
    if (!this.returned) return this.around;
    const inner = this.opened(this.came.length - 1, null);
    if (!inner.length) return this.returned;
    const id = this.trail.add(KIND.gathered, 0, 0);
    for (const each of [this.returned, ...inner]) this.trail.link(each);
    return id;
  }
  /** The event of a value that is handed on just now. 0 if it is not known which one that is. */
  private sourceOf(value: Value): number {
    const { asked, carried } = this;
    const isIt = (other: Value) => Object.is(other, value);
    if (this.returned) return isIt(this.brought[this.came.length - 1]) ? this.returned : 0;
    if (!asked) return carried && isIt(carried.value) ? carried.id : 0;
    const at = asked.values.findIndex(isIt);
    if (at >= 0) return at === asked.values.findLastIndex(isIt) ? asked.ids[at] : 0;
    // Whoever waits for many things goes through them in their order.
    const [list] = asked.values;
    const next = asked.waits.length;
    let found = 0;
    if (list instanceof List && next < list.items.length && isIt(list.items[next])) eachWriter(list, next, (id, isPart) => (found = isPart ? partOf(this.trail, id) : id));
    return found;
  }
  /** Links the event at hand with what came back from functions since then, and forgets that. */
  answers(from: number) {
    for (let i = from; i < this.came.length; i++) this.trail.link(this.came[i]);
    this.came.length = from;
  }

  /** From here on everything depends on a decision, up to where its ways come together. `at`: the step that decides. */
  open(mark: Shadow, id: number, at: number, height: number) {
    const until = mark.regions.ends[at];
    const last = mark.until.length - 1;
    // One that ends at the same place as the one around it takes its place, and is itself under that.
    if (last >= 0 && mark.until[last] === until) mark.under[last] = id;
    else {
      mark.under.push(id);
      mark.until.push(until);
      mark.heights.push(height);
      mark.first.push(mark.forks.length);
      mark.next = until;
    }
    if (mark.regions.givenFrom(at).length) this.reaches(mark, at, id);
    mark.control = mark.since = id;
  }
  /** A decision may have kept something from being done, which is settled where the ways come together. */
  private reaches({ forks, first }: Shadow, at: number, id: number) {
    // In a loop only the last time counts, since by then the variables are what the times before have left.
    const known = forks.findIndex((fork, i) => i >= first[first.length - 1] && fork.at === at);
    if (known >= 0) forks.splice(known, 1);
    forks.push({ at, id });
  }
  /** One that goes straight to where the ways come together does nothing, but may leave something undone. */
  passes(mark: Shadow, frame: Frame, at: number, id: number) {
    if (!mark.regions.givenFrom(at).length) return;
    if (mark.until[mark.until.length - 1] === mark.regions.ends[at]) this.reaches(mark, at, id);
    else this.spare(mark, frame, [{ at, id }]);
  }
  /** The ways come together here. */
  private meet(mark: Shadow, frame: Frame, pc: number) {
    while (mark.until[mark.until.length - 1] === pc) {
      const id = mark.under.pop()!;
      mark.until.pop();
      this.spareAll(mark, frame, mark.first.pop()!);
      const top = mark.stack.length - 1;
      // If a value was laid down on the way, which one it is was decided there.
      if (top >= mark.heights.pop()! && mark.stack[top] >= 0) {
        const chosen = this.trail.add(KIND.chosen, this.trail.get(id)?.place ?? mark.here, id);
        this.trail.link(mark.stack[top]);
        mark.stack[top] = chosen;
      }
    }
    this.settleControl(mark);
  }
  private spareAll(mark: Shadow, frame: Frame, first: number) {
    if (mark.forks.length > first) this.spare(mark, frame, mark.forks.splice(first));
  }
  /** A variable that would have been given something, had it gone the other way, has its old value because of the decision. */
  spare(mark: Shadow, frame: Frame, forks: readonly { at: number; id: number }[]) {
    const spared = new Map<number | Cell, number>();
    // The newest first, for the others are behind that one anyway. They are named beside it.
    for (let i = forks.length - 1; i >= 0; i--) for (const pc of mark.regions.givenFrom(forks[i].at)) {
      const n = frame.words[pc + 1];
      const isSlot = frame.words[pc] === NUMBER_OF.SET_SLOT;
      const held = isSlot ? n : frame.words[pc] === NUMBER_OF.SET_CELL ? frame.slots[n] : frame.cells[n];
      if ((typeof held !== 'number' && !(held instanceof Cell)) || spared.has(held)) continue;
      const before = typeof held === 'number' ? mark.slots[held] : (held.mark as number);
      if (!before || before > forks[i].id) continue;
      const id = this.trail.add(KIND.chosen, 0, forks[i].id);
      this.trail.link(before);
      for (let k = i - 1; k >= 0; k--) if (forks[k].id > before && mark.regions.givenFrom(forks[k].at).includes(pc)) this.trail.link(forks[k].id, true);
      spared.set(held, id);
      if (typeof held === 'number') mark.slots[held] = id;
      else held.mark = id;
    }
  }
  /** The function ends, and with it every region that reaches to its end. What others may still look at was spared by these as well. */
  leaves(mark: Shadow, frame: Frame) {
    this.spareAll(mark, frame, 0);
  }
  private settleControl(mark: Shadow) {
    const last = mark.until.length - 1;
    mark.next = last < 0 ? -1 : mark.until[last];
    mark.control = last < 0 ? mark.call : mark.under[last];
    mark.since = mark.control;
  }
  /** What a variable or a place holds after it was given this. That it was given there may be due to a decision of its own. */
  kept(mark: Shadow, id: number): number {
    if (id > mark.since) return id;
    const made = this.event(mark, KIND.kept);
    this.trail.link(id);
    return made;
  }

  /** A value is put somewhere by something that is known already, such as a call. `id` is less than 0 if it was only a part of what came from there. `way`: what said where. */
  keep(because: number, id: number, way = 0): number {
    const own = ownOf(this.trail, id);
    const put = this.trail.add(KIND.kept, this.trail.placeOf(because), this.trail.underOf(because));
    this.trail.link(own);
    this.trail.link(way, true);
    return put;
  }

  /** One event for all that is in an object. */
  whole(mark: Place, object: Obj, seen?: Set<Obj>): number {
    const known = seen ? 0 : wholeOf(object);
    if (known) return known;
    const inner: number[] = [];
    if (seen) {
      // Whoever goes into the depth meets what is in the things that are in it.
      seen.add(object);
      const values = object instanceof List ? object.items : object.values;
      for (const each of values) if (each instanceof Obj && !(each instanceof Func) && !seen.has(each)) inner.push(this.whole(mark, each, seen));
      if (object.inner instanceof Map) for (const pair of object.inner) for (const each of pair) if (each instanceof Obj && !seen.has(each)) inner.push(this.whole(mark, each, seen));
    }
    const id = this.trail.add(KIND.gathered, mark.here, mark.control);
    eachIn(object, (each) => this.trail.link(each));
    for (const each of inner) this.trail.link(each);
    if (!seen && !markOf(object).behind) keepWhole(object, id);
    return id;
  }

  /** Nobody can say any more what in an object is from where. An event did something to it, and everything else that was known is behind that. */
  spoil(object: Obj, id: number, given: readonly number[] = []) {
    const mark = { here: this.trail.get(id)?.place ?? 0, control: 0 };
    const before = this.whole(mark, object);
    const made = this.trail.add(KIND.made, mark.here, 0);
    for (const each of [id, before, ...given]) this.trail.link(each);
    writeAll(this.trail, object, made);
  }

  /** A built-in function is called from a step. Gives out the event of what it says. */
  outside(mark: Place, turn: Value, self: Value, selfId: number, { values, ids }: Given, run: () => Value): number {
    const isBound = turn instanceof Native && isCallable(turn.inner as Value);
    const effect = isBound ? handsOver : turn instanceof Obj ? this.library.get(turn) : undefined;
    const wholes: number[] = [];
    if (!effect?.isLight) {
      const look = (value: Value) => {
        if (isThing(value)) wholes.push(this.whole(mark, value, effect?.isDeep ? new Set() : undefined));
      };
      look(self);
      values.forEach(look);
    }
    const id = this.event(mark, KIND.asked);
    this.trail.link(selfId, self instanceof Obj);
    if (self instanceof Obj) this.trail.link(markOf(self).moved, true);
    if (effect?.isCounting && self instanceof Obj) this.trail.link(markOf(self).size || markOf(self).base);
    if (!effect?.isBlind) ids.forEach((each, i) => effect?.puts?.includes(i) || this.trail.link(each, effect?.places?.includes(i)));
    for (const each of wholes) this.trail.link(each);
    return this.within(mark, effect, id, self, { values, ids, bound: isBound ? (markOf(turn).row ?? []) : null }, run);
  }
  private within(mark: Place, effect: Effect | undefined, id: number, self: Value, given: Given & Pick<Asked, 'bound'>, run: () => Value): number {
    const from = this.came.length;
    const asked: Asked = { ...given, from, heard: from, sum: 0, waits: [] };
    const [around, before] = [this.around, this.asked];
    this.begins(id);
    this.asked = asked;
    this.found = 0;
    const length = self instanceof List ? self.items.length : 0;
    let result: Value;
    try {
      result = run();
    } catch (error) {
      // It may have changed something before it failed.
      if (effect?.after) for (const each of [self, ...given.values]) if (each instanceof Obj) this.spoil(each, id);
      throw error;
    } finally {
      this.around = around;
      this.asked = before;
    }
    let made = id;
    if (this.came.length > from) {
      // Unless more is known about it, it may have looked at all that it was given on the way.
      const inner = effect && !effect.isDeep ? [] : this.opened(from, mark, effect?.isDeep);
      // What it said depends on what it was told on the way as well, so the first event only holds together what it was given.
      this.trail.turn(id, KIND.gathered);
      made = this.trail.add(KIND.asked, mark.here, mark.control);
      this.trail.link(id);
      for (const each of [...this.came.slice(from), ...inner]) this.trail.link(each);
    }
    const kept = (each: number) => this.keep(made, each);
    const answer = effect?.after?.({ tracer: this, self, asked, result, id: made, length, came: this.came.slice(from), kept });
    this.trail.close(made);
    const better = Math.abs(answer ?? 0);
    this.came.length = from;
    if (better) {
      // It is known which of all these things was given out, so the answer need not be made of everything.
      // If it was there since all of it was made, no other event had this value.
      made = this.trail.add(answer! < 0 ? KIND.asked : KIND.found, mark.here, mark.control);
      this.trail.link(better);
      this.trail.link(id, true);
    }
    if (result instanceof Obj && !result.mark) markNew(result, made);
    if (result instanceof Obj && asked.waits.length) this.bound.set(result, asked.waits);
    return made;
  }

  /** A built-in function is called by another one, which hands on what it has. */
  native(turn: Native, self: Value, values: Value[], run: () => Value): Value {
    const frame = this.machine.top;
    const mark = frame && shadowOf(frame);
    // Where nothing else is at work, somebody has waited for an answer.
    const because = this.around || (mark?.one ?? 0);
    if (!because) return run();
    const known = this.handed(values);
    const ids = known.map((each) => (each > 0 ? each : because));
    let result: Value;
    const id = this.outside(mark ?? { here: 0, control: 0 }, turn, self, because, { values, ids }, () => (result = run()));
    this.comes(id, result);
    this.returned = id;
    return result;
  }

  /** A frame is laid on top: a function begins, or goes on. */
  entered(frame: Frame, caller: Frame | null) {
    const known = frame.mark as Shadow | null;
    if (known) {
      if (frame.stack.length > known.stack.length) {
        // It gets the very value that somebody has handed in, or that the promise came to.
        const source = this.around && this.sourceOf(frame.stack[frame.stack.length - 1]);
        const id = this.event(known, frame.wake === 'return' ? KIND.gathered : source ? KIND.read : KIND.made);
        this.trail.link(source);
        this.trail.link(this.around, source > 0);
        this.trail.link(known.wait, source > 0);
        known.stack.push(id);
      }
      known.wait = 0;
      known.since = this.trail.next - 1;
      return this.goesOn();
    }
    const { code, context } = frame;
    const { coming } = this;
    if (coming?.code === code) {
      this.coming = null;
      frame.mark = new Shadow(frame, this.baseOf(code), coming.id, coming.args);
      if (!code.isArrow) context.mark = coming.self;
      // A new object is made by the call itself.
      if (frame.makes && context.self instanceof Obj && !context.self.mark) markNew(context.self, coming.id);
      return this.goesOn();
    }
    const by = caller && shadowOf(caller);
    const handed = this.handed(frame.args);
    // If it is not known where they are from, they may be from anything that the built-in function has heard so far.
    const cause = this.around && !handed.some(Boolean) ? this.heard() : this.around;
    const id = this.trail.add(KIND.called, by?.here ?? 0, by?.control ?? 0);
    this.trail.link(cause);
    if (!this.around && by) {
      this.trail.link(by.one);
      this.trail.link(by.other);
    }
    const mark = (frame.mark = new Shadow(frame, this.baseOf(code), id, handed.map((each) => (each > 0 ? each : id))));
    mark.counted = handed.indexOf(-1);
    if (!code.isArrow) context.mark ??= id;
    if (frame.makes && context.self instanceof Obj && !context.self.mark) markNew(context.self, id);
    this.goesOn();
  }
  /** The steps of a function are at work from here on, and nobody who called it. */
  private goesOn() {
    this.begins(0);
    this.asked = this.carried = null;
  }
  /** One event for all that the built-in function at work was given, and for what functions have said to it since. */
  private heard(): number {
    const { asked, came } = this;
    if (!asked || came.length === asked.heard) return asked?.sum || this.around;
    const inner = this.opened(asked.heard, null);
    const id = this.trail.add(KIND.gathered, 0, 0);
    for (const each of [asked.sum || this.around, ...came.slice(asked.heard), ...inner]) this.trail.link(each);
    asked.heard = came.length;
    return (asked.sum = id);
  }
  /**
   * Where the arguments come from that a built-in function passes on, 0 where nothing else is known than that they come from it, and less
   * where it has only counted. Most hand over one thing of a list after the other, with its place.
   */
  private handed(args: readonly Value[]): number[] {
    const { asked } = this;
    const ids = args.map(() => 0);
    if (!this.around) return ids;
    if (!asked) return args.map((each) => this.sourceOf(each));
    const end = args.length - 1;
    const list = args[end];
    const at = args[end - 1];
    if (list instanceof Obj && typeof at === 'number' && end >= 2 && !(list instanceof Func)) {
      const isThere = list instanceof List ? list.items[at] === args[end - 2] : list.get(this.machine, at) === args[end - 2];
      if (isThere) {
        const found: number[] = [];
        eachWriter(list, at, (each, isPart) => found.push(isPart ? -each : each));
        if (found.length === 1) ids[end - 2] = ownOf(this.trail, found[0]);
        ids[end - 1] = -1;
        // What a fold has come to so far is what the function said the last time.
        if (end === 3) ids[0] = (this.came.length > asked.from ? this.came[this.came.length - 1] : asked.ids[1]) ?? 0;
      }
      return ids;
    }
    // The same before there is a list.
    const [source] = asked.values;
    if (end === 1 && typeof args[1] === 'number' && source instanceof List && source.items[args[1]] === args[0]) {
      eachWriter(source, args[1], (each, isPart) => (ids[0] = ownOf(this.trail, isPart ? -each : each)));
      ids[1] = -1;
      return ids;
    }
    if (asked.bound?.length === args.length - asked.values.length) return [...asked.bound, ...asked.ids];
    // `call` passes everything on but the first, and `apply` what is in its list.
    if (asked.values.length === args.length + 1 && args.every((each, i) => Object.is(each, asked.values[i + 1]))) return asked.ids.slice(1);
    const all = asked.values[asked.values.length - 1];
    if (all instanceof List && all.items.length === args.length && args.every((each, i) => Object.is(each, all.items[i]))) return idsOf(this.trail, all);
    return ids;
  }

  /** Before and after a run inside another one: whoever began it goes on where it was. */
  begin() {
    return { around: this.around, asked: this.asked, came: this.came.length, coming: this.coming };
  }
  end({ around, asked, coming }: ReturnType<Ledger['begin']>) {
    this.around = around;
    this.asked = asked;
    this.coming = coming;
  }
  /** A step did not come to its end. */
  failed(before: ReturnType<Ledger['begin']>, error: object) {
    this.came.length = before.came;
    this.around = 0;
    this.coming = null;
    const frame = this.machine.top;
    const mark = frame && shadowOf(frame);
    if (this.isThrowing) this.throwers.set(error, this.thrown);
    this.isThrowing = false;
    this.thrown = this.throwers.get(error) ?? 0;
    if (this.thrown || !frame || !mark) return;
    this.thrown = this.event(mark, KIND.failed);
    this.throwers.set(error, this.thrown);
    for (const each of mark.stack.slice(-3)) this.trail.link(each);
    this.trail.link(mark.one);
    this.trail.link(mark.other);
  }
  /** Something is about to be thrown that is known already. */
  throws(id: number) {
    this.thrown = id;
    this.isThrowing = true;
  }
  throwsNothing() {
    this.thrown = 0;
    this.isThrowing = false;
  }
  /** Something thrown was caught. `frame` goes on at its handler. */
  caught(frame: Frame) {
    const mark = shadowOf(frame);
    const count = frame.handlers.length;
    const { under, at } = mark.tries[count];
    mark.tries.length = count;
    mark.stack.length = frame.stack.length - 1;
    mark.stack.push(this.thrown);
    for (const each of [mark.under, mark.until, mark.heights]) each.length = under;
    mark.forks.length = mark.first[under] ?? mark.forks.length;
    mark.first.length = under;
    this.settleControl(mark);
    const id = this.trail.add(KIND.caught, this.trail.placeOf(this.thrown), mark.control);
    this.trail.link(this.thrown);
    this.open(mark, id, at, frame.stack.length - 1);
    this.thrown = 0;
  }
  /** A promise has its answer. */
  settled(promise: Obj, value: Value, isBroken: boolean) {
    const source = (isBroken && this.thrown) || this.sourceOf(value);
    const cause = this.cause();
    const parts = (source ? null : this.bound.get(promise))?.map((each) => markOf(each).base) ?? [];
    const id = this.trail.add(source ? KIND.kept : KIND.gathered, 0, 0);
    this.trail.link(source);
    this.trail.link(cause, source > 0);
    for (const each of parts) this.trail.link(each);
    this.thrown = 0;
    markNew(promise, id);
    if (!(value instanceof Obj) || value.mark) return;
    markNew(value, id);
    if (!(value instanceof List) || value.items.length !== parts.length) return;
    markOf(value).row = value.items.map((each, i) => {
      if (!(each instanceof Obj) || each.mark) return parts[i];
      // How each of them went is told by an object that was only made for that.
      markNew(each, id);
      for (const key of ['value', 'reason']) if (each.own(key)) writePlace(each, key, parts[i]);
      return 0;
    });
  }
  /** Somebody waits for a promise, and goes on because of its answer, and because of having waited. */
  waits(promise: Obj) {
    const cause = this.cause();
    this.asked?.waits.push(promise);
    return (run: (value: Value) => void) => (value: Value) => {
      const id = markOf(promise).base;
      const both = this.trail.add(KIND.gathered, 0, 0);
      this.trail.link(id);
      this.trail.link(cause, true);
      this.begins(both);
      // If it was put together from many answers, no single event had it before.
      if (this.trail.get(id)?.kind === KIND.kept) this.carried = { value, id };
      run(value);
      this.carried = null;
    };
  }

  /** What made the value on top of the stack. */
  top = (frame: Frame): number => shadowOf(frame).stack.at(-1) ?? 0;
}
