/** Iterators, generators, promises and the clock: everything that is asked for one thing after the other, or later. */

import { nameOf, toNumber } from '../convert.ts';
import { attempt, endsOf, newPromise, pledgeOf, promised, whenSettled } from '../jobs.ts';
import type { Machine } from '../frame.ts';
import { askLater, resultOf, wakeUp } from '../sleepers.ts';
import { CONFIGURABLE, HIDDEN, isCallable, List, Obj, type NativeBody, type Value } from '../values.ts';

/** Gives out one value after the other, and null when there is none left. */
type Supply = () => { value: Value } | null;

/** A kind of iterator that is written here and not in the program. `over` makes one. */
export function offerWalk(machine: Machine, title: string): { line: Obj; over: (supply: Supply) => Obj } {
  const line = new Obj(machine.realm.iterator);
  machine.equip(line, {
    next: [0, (_, self) => {
      if (!(self instanceof Obj) || self.kind !== title) return machine.fail('TypeError', `next method called on incompatible receiver ${nameOf(self)}`);
      const found = (self.inner as Supply | null)?.() ?? null;
      if (!found) self.inner = null;
      return resultOf(machine, found?.value, !found);
    }],
  });
  line.put(Symbol.toStringTag, title, CONFIGURABLE);
  return {
    line,
    over(supply) {
      const walk = new Obj(line, title);
      walk.inner = supply;
      return walk;
    },
  };
}

export function addWaiting(machine: Machine) {
  const { realm } = machine;
  const itself: NativeBody = (_, self) => self;
  realm.iterator.put(Symbol.iterator, machine.native('[Symbol.iterator]', 0, itself), HIDDEN);
  realm.asyncGenerator.put(Symbol.asyncIterator, machine.native('[Symbol.asyncIterator]', 0, itself), HIDDEN);
  for (const wake of ['next', 'return', 'throw'] as const) {
    machine.equip(realm.generator, { [wake]: [1, (_, self, [value]) => {
      const { value: given, isDone } = wakeUp(machine, self, wake, value);
      return resultOf(machine, given, isDone);
    }] });
    machine.equip(realm.asyncGenerator, { [wake]: [1, (_, self, [value]) => askLater(machine, self, wake, value)] });
  }
  realm.generator.put(Symbol.toStringTag, 'Generator', CONFIGURABLE);

  // Going through a list. The machine takes a shorter way as long as these two are what they are here.
  const walk = offerWalk(machine, 'Array Iterator');
  realm.listIterator = walk.line;
  realm.listStep = walk.line.own('next')!.value as Obj;
  const through = (what: 'keys' | 'values' | 'entries'): NativeBody => (_, self) => {
    const from = machine.objectOf(self);
    let i = 0;
    return walk.over(() => {
      const length = from instanceof List ? from.items.length : toNumber(machine, from.get(machine, 'length'));
      if (i >= length) return null;
      const at = i++;
      return { value: what === 'keys' ? at : what === 'values' ? from.get(machine, at) : machine.list([at, from.get(machine, at)]) };
    });
  };
  for (const what of ['keys', 'values', 'entries'] as const) machine.equip(realm.list, { [what]: [0, through(what)] });
  realm.listWalk = realm.list.own('values')!.value as Obj;
  realm.list.put(Symbol.iterator, realm.listWalk, HIDDEN);

  addPromises(machine);
  addClock(machine);
}

/** The clock of the machine, which jumps instead of waiting. */
function addClock(machine: Machine) {
  const { globals, jobs } = machine;
  /** One that rings again and again gets a new number each time, but is known by the first. */
  const numbers = new Map<number, number>();
  const later = (isRepeated: boolean): NativeBody => (_, __, [turn, wait, ...args]) => {
    const pause = Math.max(1, toNumber(machine, wait) || 0);
    const run = () => {
      if (isRepeated) numbers.set(first, jobs.later(pause, run));
      machine.call(turn, undefined, args);
    };
    const first = jobs.later(pause, run);
    numbers.set(first, first);
    return first;
  };
  const callOff: NativeBody = (_, __, [number]) => jobs.callOff(numbers.get(number as number) ?? -1);
  machine.equip(globals, {
    setTimeout: [2, later(false)], setInterval: [2, later(true)], clearTimeout: [1, callOff], clearInterval: [1, callOff],
    queueMicrotask: [1, (_, __, [turn]) => jobs.add(() => void machine.call(turn, undefined, []))],
  });
  const performance = machine.object();
  machine.equip(performance, { now: [0, () => jobs.now] });
  globals.put('performance', performance, HIDDEN);
}

type Ends = ReturnType<typeof endsOf>;
/** What is done with each of many promises, by its place among them. */
type Each = (value: Value, i: number) => void;

function addPromises(machine: Machine) {
  const { realm } = machine;
  const end = (run: (value: Value) => void) => machine.native('', 1, (_, __, [value]) => run(value) as undefined);
  const made = machine.offer('Promise', 1, realm.promise, (_, __, [turn], target) => {
    if (!target) return machine.fail('TypeError', "Promise constructor cannot be invoked without 'new'");
    if (!isCallable(turn)) return machine.fail('TypeError', `Promise resolver ${nameOf(turn)} is not a function`);
    const promise = newPromise(machine, machine.lineOf(target, realm.promise));
    const { resolve, reject } = endsOf(machine, promise);
    attempt(() => machine.call(turn, undefined, [end(resolve), end(reject)]), reject);
    return promise;
  });

  /** A new promise with its two ends, of the kind that a class of the program makes if it is asked to. */
  const ofKind = (maker: Value): { promise: Obj; ends: Ends } => {
    if (maker === made || maker === undefined) {
      const promise = newPromise(machine);
      return { promise, ends: endsOf(machine, promise) };
    }
    let given: Value[] = [];
    const promise = machine.construct(maker, [machine.native('', 2, (_, __, args) => void (given = args))]);
    const call = (i: number) => (value: Value) => void machine.call(given[i], undefined, [value]);
    return { promise, ends: { resolve: call(0), reject: call(1) } };
  };
  made.put(Symbol.species, machine.accessor(machine.native('get [Symbol.species]', 0, (_, self) => self)), CONFIGURABLE);

  /** Waits for many. `begin` says what each of them means for the whole, and `whenNone` what to do if there are none. */
  const gather = (begin: (ends: Ends, count: number) => { kept: Each; broken: Each }, whenNone: (ends: Ends) => void): NativeBody => (_, maker, [values]) => {
    const { promise, ends } = ofKind(maker);
    const all: Value[] = [];
    if (!attempt(() => machine.each(values, (value) => void all.push(value)) as undefined, ends.reject)) return promise;
    if (!all.length) whenNone(ends);
    const { kept, broken } = begin(ends, all.length);
    all.forEach((value, i) => whenSettled(machine, value, (given) => kept(given, i), (reason) => broken(reason, i)));
    return promise;
  };
  /** Puts each in its place, and hands them on together when the last has come. */
  const collect = (count: number, done: (results: Value[]) => void): Each => {
    const results: Value[] = new Array(count).fill(undefined);
    let left = count;
    return (value, i) => {
      results[i] = value;
      if (--left === 0) done(results);
    };
  };
  const told = (status: string, name: string, value: Value) => {
    const result = machine.object();
    result.put('status', status);
    result.put(name, value);
    return result;
  };
  const resolveAll = (ends: Ends) => (results: Value[]) => ends.resolve(machine.list(results));
  const noneKept = (ends: Ends) => (errors: Value[]) =>
    ends.reject(machine.construct(machine.globals.get(machine, 'AggregateError'), [machine.list(errors), 'All promises were rejected']));
  machine.equip(made, {
    resolve: [1, (_, maker, [value]) => {
      if (pledgeOf(value) && (value as Obj).get(machine, 'constructor') === maker) return value;
      const { promise, ends } = ofKind(maker);
      ends.resolve(value);
      return promise;
    }],
    reject: [1, (_, maker, [reason]) => {
      const { promise, ends } = ofKind(maker);
      ends.reject(reason);
      return promise;
    }],
    withResolvers: [0, (_, maker) => {
      const result = machine.object();
      const { promise, ends } = ofKind(maker);
      result.put('promise', promise);
      for (const [name, run] of Object.entries(ends)) result.put(name, end(run));
      return result;
    }],
    all: [1, gather((ends, count) => ({ kept: collect(count, resolveAll(ends)), broken: ends.reject }), (ends) => resolveAll(ends)([]))],
    allSettled: [1, gather((ends, count) => {
      const put = collect(count, resolveAll(ends));
      return { kept: (value, i) => put(told('fulfilled', 'value', value), i), broken: (reason, i) => put(told('rejected', 'reason', reason), i) };
    }, (ends) => resolveAll(ends)([]))],
    any: [1, gather((ends, count) => ({ kept: ends.resolve, broken: collect(count, noneKept(ends)) }), (ends) => noneKept(ends)([]))],
    race: [1, gather((ends) => ({ kept: ends.resolve, broken: ends.reject }), () => {})],
  });

  /** What `then` was given is run on what comes, and what that returns settles the next promise. */
  const then: NativeBody = (_, self, [onKept, onBroken]) => {
    if (!pledgeOf(self)) return machine.fail('TypeError', `Method Promise.prototype.then called on incompatible receiver ${nameOf(self)}`);
    const maker = (self as Obj).get(machine, 'constructor');
    const { promise: next, ends } = ofKind(maker instanceof Obj && maker !== made ? maker.get(machine, Symbol.species) ?? made : made);
    const through = (turn: Value, usual: (value: Value) => void) => (value: Value) => {
      if (!isCallable(turn)) return usual(value);
      const given = attempt(() => machine.call(turn, undefined, [value]), ends.reject);
      if (given) ends.resolve(given.value);
    };
    whenSettled(machine, self, through(onKept, ends.resolve), through(onBroken, ends.reject));
    return next;
  };
  const thenOf = (promise: Value, args: Value[]) => machine.call(machine.objectOf(promise).get(machine, 'then'), promise, args);
  machine.equip(realm.promise, {
    then: [2, then],
    catch: [1, (_, self, [onBroken]) => thenOf(self, [undefined, onBroken])],
    finally: [1, (_, self, [turn]) => {
      if (!isCallable(turn)) return thenOf(self, [turn, turn]);
      const after = (go: (value: Value) => Value) => machine.native('', 1, (__, ___, [value]) =>
        thenOf(promised(machine, machine.call(turn, undefined, [])), [machine.native('', 0, () => go(value))]));
      return thenOf(self, [after((value) => value), after((reason) => machine.throw(reason))]);
    }],
  });
  realm.promise.put(Symbol.toStringTag, 'Promise', CONFIGURABLE);
}
