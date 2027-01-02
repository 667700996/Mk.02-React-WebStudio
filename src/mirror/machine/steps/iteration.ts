/**
 * Going through things one after the other.
 *
 * What is gone through is asked for its iterator, and that for one result after the other, each of them an object. For lists and
 * generators that nobody has tampered with the same can be had without all these objects, and nobody can tell the difference.
 */

import { ENUMERABLE, isCallable, List, HOLE, Obj, type Key, type Value } from '../values.ts';
import { Leaving, Thrown, type Frame, type Machine, type StepBody, type Wake } from '../frame.ts';
import { attempt, endsOf, newPromise, whenSettled } from '../jobs.ts';
import { resultOf } from '../sleepers.ts';

/** Something that is being gone through. It lies on the stack like a value, but no program ever sees it. */
type Walk = { next(): boolean; value: Value; close(): void; isDone: boolean; /** For one through a plain list: which, and where it is. */ list?: List; at?: number };

function ofList(list: List): Walk {
  return {
    list,
    at: 0,
    value: undefined,
    isDone: false,
    next() {
      if (this.isDone || this.at! >= list.items.length) return !(this.isDone = true);
      const value = list.items[this.at!++];
      this.value = value === HOLE ? undefined : value;
      return true;
    },
    close() {},
  };
}

/** What an iterator said: its value, or that it is done. */
function unpack(machine: Machine, walk: Walk, result: Value): boolean {
  if (!(result instanceof Obj)) return machine.fail('TypeError', `Iterator result ${String(result)} is not an object`);
  walk.isDone = true;
  if (result.get(machine, 'done')) return false;
  walk.value = result.get(machine, 'value');
  walk.isDone = false;
  return true;
}

/**
 * An iterator with its method, which is looked up only once. `isLifted`: somebody waits for its results, and it knows nothing of waiting.
 * `wake`: how the generator was woken that hands on to it.
 */
type Stepper = { iterator: Obj; turn: Value; isLifted: boolean; wake: Wake };
function ofIterator(machine: Machine, stepper: Stepper): Walk & Stepper {
  const { iterator, turn } = stepper;
  return {
    ...stepper,
    value: undefined,
    isDone: false,
    next() {
      if (this.isDone) return false;
      this.isDone = true; // If it throws, nobody asks it for anything again, not even to close.
      return unpack(machine, this, machine.call(turn, iterator, []));
    },
    close() {
      const end = iterator.get(machine, 'return');
      if (end === undefined || end === null) return;
      const result = machine.call(end, iterator, []);
      if (!(result instanceof Obj)) machine.fail('TypeError', `${String(result)} is not an object`);
    },
  };
}

export function stepperOf(machine: Machine, value: Value, isAsync = false): Stepper {
  const at = value === undefined || value === null ? undefined : (value instanceof Obj ? value : machine.kindOf(value));
  let open = isAsync ? at?.get(machine, Symbol.asyncIterator, value) : undefined;
  const isLifted = isAsync && (open === undefined || open === null);
  if (!isAsync || isLifted) open = at?.get(machine, Symbol.iterator, value);
  if (!isCallable(open)) return machine.fail('TypeError', `${machine.describe(value)} is not iterable`);
  const iterator = machine.call(open, value, []);
  if (!(iterator instanceof Obj)) return machine.fail('TypeError', 'Result of the Symbol.iterator method is not an object');
  return { iterator, turn: iterator.get(machine, 'next'), isLifted, wake: 'next' };
}

/** The promise of a result that is there already. */
function ready(machine: Machine, value: Value): Value {
  const promise = newPromise(machine);
  endsOf(machine, promise).resolve(resultOf(machine, value, true));
  return promise;
}
/** Tells an iterator whose results are waited for that it is over, and gives out what has to be waited for now. Null if there is nothing. */
function closing(machine: Machine, { iterator, isDone, isLifted }: Walk & Stepper): { value: Value } | null {
  if (isDone) return null;
  const end = iterator.get(machine, 'return');
  if (end === undefined || end === null) return isLifted ? { value: ready(machine, undefined) } : null;
  return { value: asked(machine, isLifted, () => machine.call(end, iterator, [])) };
}

/** Lets something be asked that may have to be waited for. Of an iterator that knows nothing of waiting, its value is waited for. */
export function asked(machine: Machine, isLifted: boolean, ask: () => Value): Value {
  if (!isLifted) return ask();
  const promise = newPromise(machine);
  const { resolve, reject } = endsOf(machine, promise);
  attempt(() => {
    const result = ask();
    if (!(result instanceof Obj)) return machine.fail('TypeError', `Iterator result ${String(result)} is not an object`);
    const isDone = Boolean(result.get(machine, 'done'));
    whenSettled(machine, result.get(machine, 'value'), (value) => resolve(resultOf(machine, value, isDone)), reject);
  }, reject);
  return promise;
}

export function walkOver(machine: Machine, value: Value): Walk {
  if (value instanceof List && machine.isPlainList(value)) return ofList(value);
  return ofIterator(machine, stepperOf(machine, value));
}

/** Whether somebody else answers for it. */
const isProxy = (value: Obj) => value.follow !== Obj.prototype.follow;

/**
 * The names that `for (… in …)` goes through, those of the objects behind included. They are gathered at the beginning, but one that is
 * gone when its turn comes is left out. A proxy is asked about each of them only then.
 */
function ofNames(machine: Machine, value: Value): Walk {
  const from = value === undefined || value === null ? null : machine.objectOf(value);
  const names: Key[] = [];
  const seen = new Set<Key>();
  for (let at = from; at; at = at.proto) {
    for (const key of at.keys()) {
      if (typeof key === 'symbol' || seen.has(key)) continue;
      seen.add(key);
      if (isProxy(at) || at.own(key)!.flags & ENUMERABLE) names.push(key);
    }
  }
  const isThere = (key: Key) => {
    for (let at = from; at; at = at.proto) {
      const own = at.own(key);
      if (own) return !isProxy(at) || (own.flags & ENUMERABLE) !== 0;
    }
    return false;
  };
  let i = 0;
  return {
    value: undefined,
    isDone: false,
    next() {
      while (i < names.length && !isThere(names[i])) i++;
      if (i >= names.length) return !(this.isDone = true);
      this.value = String(names[i++]);
      return true;
    },
    close() {},
  };
}

const walkAt = (frame: Frame, below = 0) => frame.stack[frame.stack.length - 1 - below] as unknown as Walk;
const lay = (frame: Frame, walk: Walk) => frame.push(walk as unknown as Value);

export const ITERATION = {
  WALK: (frame) => lay(frame, walkOver(frame.machine, frame.pop())),
  WALK_NAMES: (frame) => lay(frame, ofNames(frame.machine, frame.pop())),
  /** Always asks the iterator itself. `n`: 1 if it may be one whose results have to be waited for. */
  WALK_ASKING: (frame, n) => lay(frame, ofIterator(frame.machine, stepperOf(frame.machine, frame.pop(), n === 1))),
  /** Lays down the next value, or goes to `n` when there is none. */
  STEP(frame, n) {
    const walk = walkAt(frame);
    if (walk.next()) frame.push(walk.value);
    else frame.pc = n;
  },
  /** The same for a pattern, where a missing value is undefined. The walk lies `n` below the top. */
  NEXT(frame, n) {
    const walk = walkAt(frame, n);
    frame.push(walk.next() ? walk.value : undefined);
  },
  REMAINING(frame, n) {
    const walk = walkAt(frame, n);
    const rest: Value[] = [];
    while (walk.next()) rest.push(walk.value);
    frame.push(frame.machine.list(rest));
  },
  CLOSE(frame) {
    const walk = frame.pop() as unknown as Walk;
    if (!walk.isDone) walk.close();
  },
  /** Something was thrown on the way, and that is what counts, whatever the iterator says to being closed. */
  CLOSE_AND_THROW(frame) {
    const thrown = frame.pop();
    const walk = frame.pop() as unknown as Walk;
    try {
      if (!walk.isDone) walk.close();
    } catch (error) {
      if (!(error instanceof Thrown) || !((thrown as unknown) instanceof Thrown)) throw error;
    }
    throw thrown;
  },
  /** An iterator whose results have to be waited for is asked here, and what it says is unpacked afterwards. */
  ASK(frame) {
    const { iterator, turn, isLifted } = walkAt(frame) as Walk & Stepper;
    frame.push(asked(frame.machine, isLifted, () => frame.machine.call(turn, iterator, [])));
  },
  UNPACK(frame, n) {
    const result = frame.pop();
    const walk = walkAt(frame);
    if (unpack(frame.machine, walk, result)) frame.push(walk.value);
    else frame.pc = n;
  },
  /** Goes to `n` if there is nobody to be told that it is over. */
  ASK_TO_CLOSE(frame, n) {
    const given = closing(frame.machine, frame.pop() as unknown as Walk & Stepper);
    if (given) frame.push(given.value);
    else frame.pc = n;
  },
  /** The same after something was thrown, which stays on the stack and is what counts in the end. */
  ASK_TO_CLOSE_THROWN(frame, n) {
    const thrown = frame.pop();
    const walk = frame.pop() as unknown as Walk & Stepper;
    frame.push(thrown);
    let given: ReturnType<typeof closing> = null;
    attempt(() => void (given = closing(frame.machine, walk)) as undefined, () => {});
    if (given) frame.push((given as { value: Value }).value);
    else frame.pc = n;
  },
  CHECK_CLOSED(frame) {
    const result = frame.pop();
    if (!(result instanceof Obj)) frame.machine.fail('TypeError', `${String(result)} is not an object`);
  },

  /**
   * `yield*`: hands on to the inner iterator however this one was woken, until that is done. Below what it was given lies the iterator.
   * `n` is where it goes on then. Until then the same step comes again.
   */
  HAND_ON(frame, n) {
    const { machine, wake } = frame;
    const given = frame.pop();
    const { iterator } = walkAt(frame) as Walk & Stepper;
    frame.wake = 'next';
    const turn = iterator.get(machine, wake);
    if (wake !== 'next' && (turn === undefined || turn === null)) {
      if (wake === 'return') throw new Leaving(given);
      walkAt(frame).close();
      machine.fail('TypeError', "The iterator does not provide a 'throw' method");
    }
    const result = machine.call(turn, iterator, [given]);
    if (!(result instanceof Obj)) return machine.fail('TypeError', `Iterator result ${String(result)} is not an object`);
    if (!result.get(machine, 'done')) {
      frame.pc -= 2;
      return machine.pause(frame, 'yield', result.get(machine, 'value'));
    }
    const value = result.get(machine, 'value');
    if (wake === 'return') throw new Leaving(value);
    frame.push(value);
    frame.pc = n;
  },
  /** The same where the results have to be waited for, in two halves: what the inner iterator is asked, and what it said. */
  HAND_ON_LATER(frame) {
    const { machine, wake } = frame;
    const given = frame.pop();
    const walk = walkAt(frame) as Walk & Stepper;
    walk.wake = wake;
    frame.wake = 'next';
    const turn = wake === 'next' ? walk.turn : walk.iterator.get(machine, wake);
    if (isCallable(turn)) return frame.push(asked(machine, walk.isLifted, () => machine.call(turn, walk.iterator, [given])));
    if (wake === 'return' && walk.isLifted) return frame.push(ready(machine, given));
    if (wake === 'return') throw new Leaving(given);
    walk.close();
    machine.fail('TypeError', "The iterator does not provide a 'throw' method");
  },
  /** Lays down what it gave out, or goes to `n` with what it came to in the end. */
  TAKE_LATER(frame, n) {
    const { machine } = frame;
    const result = frame.pop();
    const { wake } = walkAt(frame) as Walk & Stepper;
    if (!(result instanceof Obj)) return machine.fail('TypeError', `Iterator result ${String(result)} is not an object`);
    const isDone = result.get(machine, 'done');
    const value = result.get(machine, 'value');
    if (isDone && wake === 'return') throw new Leaving(value);
    frame.push(value);
    if (isDone) frame.pc = n;
  },
} satisfies Record<string, StepBody>;
