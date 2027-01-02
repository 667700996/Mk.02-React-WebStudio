/**
 * # What is still to come
 *
 * A promise is a value that is not there yet and a list of those who wait for it. Whoever waits never goes on at once, but only when
 * everything that runs has come to an end, one after the other in the order in which their promises were settled.
 *
 * The clock is part of this. Nothing really waits: when all is done that can be done now, the clock jumps to the next time at which
 * something was ordered. So a program that sleeps for an hour runs in no time, and always in the same way.
 */

import { Thrown, type Jobs, type Machine } from './frame.ts';
import { isCallable, Obj, type Value } from './values.ts';

type State = 'pending' | 'kept' | 'broken';
type Waiting = { kept: (value: Value) => void; broken: (reason: Value) => void };
export type Pledge = { state: State; value: Value; waiting: Waiting[]; isHeard: boolean };

export function createJobs(): Jobs {
  let jobs: (() => void)[] = [];
  type Timer = { at: number; order: number; job: () => void };
  const timers = new Map<number, Timer>();
  let now = 0;
  let order = 0;
  return {
    get now() {
      return now;
    },
    add(job: () => void): undefined {
      jobs.push(job);
    },
    /** Orders something for later, and returns its number, by which it can be called off. */
    later(wait: number, job: () => void): number {
      timers.set(++order, { at: now + Math.max(0, wait || 0), order, job });
      return order;
    },
    callOff(number: number): undefined {
      timers.delete(number);
    },
    /** Does everything that is to be done, until nothing is left. */
    run() {
      for (;;) {
        for (let i = 0; i < jobs.length; i++) jobs[i]();
        jobs = [];
        let next: Timer | null = null;
        // They are kept in the order in which they were given, which decides between two of the same time.
        for (const timer of timers.values()) if (!next || timer.at < next.at) next = timer;
        if (!next) return;
        timers.delete(next.order);
        now = next.at;
        next.job();
      }
    },
  };
}

export const pledgeOf = (value: Value) => (value instanceof Obj && value.kind === 'Promise' ? (value.inner as Pledge) : null);

export function newPromise(machine: Machine, proto = machine.realm.promise): Obj {
  const promise = new Obj(proto, 'Promise');
  promise.inner = { state: 'pending', value: undefined, waiting: [], isHeard: false } satisfies Pledge;
  return promise;
}

function settle(machine: Machine, promise: Obj, state: State, value: Value) {
  const pledge = promise.inner as Pledge;
  const { waiting } = pledge;
  Object.assign(pledge, { state, value, waiting: [] });
  machine.follower?.settled(promise, value, state === 'broken');
  for (const each of waiting) machine.jobs.add(() => (state === 'kept' ? each.kept : each.broken)(value));
}

/** The two ends of a promise. Only what comes first counts. */
export function endsOf(machine: Machine, promise: Obj) {
  let isSpoken = false;
  const once = (run: (value: Value) => void) => (value: Value) => {
    if (isSpoken) return;
    isSpoken = true;
    run(value);
  };
  const reject = (reason: Value) => settle(machine, promise, 'broken', reason);
  const resolve = (value: Value) => {
    if (value === promise) return reject(machine.error('TypeError', 'Chaining cycle detected for promise #<Promise>'));
    if (!(value instanceof Obj)) return settle(machine, promise, 'kept', value);
    const then = attempt(() => value.get(machine, 'then'), reject);
    if (!then) return;
    if (!isCallable(then.value)) return settle(machine, promise, 'kept', value);
    // Something that can be waited for itself. It is asked only after everything that runs now.
    machine.jobs.add(() => {
      const ends = endsOf(machine, promise);
      const end = (name: 'resolve' | 'reject') => machine.native('', 1, (_, __, [given]) => void ends[name](given));
      attempt(() => machine.call(then.value, value, [end('resolve'), end('reject')]), ends.reject);
    });
  };
  return { resolve: once(resolve), reject: once(reject) };
}

/** Runs something of the program, and hands on what it throws. */
export function attempt(run: () => Value, onThrow: (reason: Value) => void): { value: Value } | null {
  try {
    return { value: run() };
  } catch (error) {
    if (!(error instanceof Thrown)) throw error;
    onThrow(error.value);
    return null;
  }
}

/** A promise of this value, or the value itself if it is one. */
export function promised(machine: Machine, value: Value): Obj {
  if (pledgeOf(value)) return value as Obj;
  const promise = newPromise(machine);
  endsOf(machine, promise).resolve(value);
  return promise;
}

export function whenSettled(machine: Machine, value: Value, onKept: Waiting['kept'], onBroken: Waiting['broken']) {
  const promise = promised(machine, value);
  const pledge = pledgeOf(promise)!;
  pledge.isHeard = true;
  const heard = machine.follower?.waits(promise);
  const [kept, broken] = heard ? [heard(onKept), heard(onBroken)] : [onKept, onBroken];
  if (pledge.state === 'pending') pledge.waiting.push({ kept, broken });
  else machine.jobs.add(() => (pledge.state === 'kept' ? kept : broken)(pledge.value));
}
