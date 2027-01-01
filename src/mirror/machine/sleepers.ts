/**
 * # Functions that stop halfway
 *
 * A generator stops at every `yield` and a function that waits at every `await`. To the machine both are the same: a frame that is taken
 * off the top and kept. What differs is who wakes it. A generator is woken by whoever asks its handle for the next value, and a function
 * that waits by the promise it waits for. One that does both has a queue, as it may be asked again before it has answered.
 */

import { attempt, endsOf, newPromise, whenSettled } from './jobs.ts';
import type { Frame, Wake, Machine } from './frame.ts';
import { Obj, type Value } from './values.ts';

type Ends = ReturnType<typeof endsOf>;
type Sleeper = {
  frame: Frame;
  state: 'asleep' | 'awake' | 'done';
  /** For one that also waits: what it was asked and has not answered yet. */
  asked: { wake: Wake; value: Value; ends: Ends }[];
};

export function handleOf(machine: Machine, frame: Frame): Obj {
  const { isAsync } = frame.code;
  const line = frame.context.callee.get(machine, 'prototype');
  const handle = new Obj(line instanceof Obj ? line : isAsync ? machine.realm.asyncGenerator : machine.realm.generator, isAsync ? 'AsyncGenerator' : 'Generator');
  handle.inner = { frame, state: 'asleep', asked: [] } satisfies Sleeper;
  return handle;
}

const sleeperOf = (machine: Machine, handle: Value, kind: string): Sleeper =>
  (handle instanceof Obj && handle.kind === kind ? (handle.inner as Sleeper) : machine.fail('TypeError', `next method called on incompatible receiver ${String(handle)}`));

export function resultOf(machine: Machine, value: Value, done: boolean): Obj {
  const result = machine.object();
  result.put('value', value);
  result.put('done', done);
  return result;
}

/** Wakes a generator, and comes back when it yields or ends. */
export function wakeUp(machine: Machine, handle: Value, wake: Wake, value: Value): { value: Value; isDone: boolean } {
  const sleeper = sleeperOf(machine, handle, 'Generator');
  if (sleeper.state === 'awake') machine.fail('TypeError', 'Generator is already running');
  if (sleeper.state === 'done') {
    if (wake === 'throw') machine.throw(value);
    return { value: wake === 'return' ? value : undefined, isDone: true };
  }
  sleeper.state = 'awake';
  let given: Value;
  try {
    given = machine.resume(sleeper.frame, wake, value);
  } catch (error) {
    sleeper.state = 'done';
    throw error;
  }
  sleeper.state = sleeper.frame.pause ? 'asleep' : 'done';
  return { value: given, isDone: !sleeper.frame.pause };
}

/** Starts a function that may have to wait, and gives out the promise of what it will return. */
export function startWaiting(machine: Machine, frame: Frame): Obj {
  const promise = newPromise(machine);
  const ends = endsOf(machine, promise);
  const go = (wake: Wake | null, value: Value) => {
    const given = attempt(() => machine.resume(frame, wake, value), ends.reject);
    if (!given) return;
    if (frame.pause) whenSettled(machine, given.value, (kept) => go('next', kept), (reason) => go('throw', reason));
    else ends.resolve(given.value);
  };
  go(null, undefined);
  return promise;
}

/** Asks a generator that also waits. It answers in the order in which it was asked. */
export function askLater(machine: Machine, handle: Value, wake: Wake, value: Value): Obj {
  const promise = newPromise(machine);
  const ends = endsOf(machine, promise);
  const given = attempt(() => void sleeperOf(machine, handle, 'AsyncGenerator').asked.push({ wake, value, ends }), ends.reject);
  const sleeper = given && ((handle as Obj).inner as Sleeper);
  if (sleeper && sleeper.state !== 'awake') answer(machine, sleeper);
  return promise;
}

function answer(machine: Machine, sleeper: Sleeper) {
  const [first] = sleeper.asked;
  if (!first) return;
  const { wake, value, ends } = first;
  const done = (settle: () => void) => {
    sleeper.asked.shift();
    settle();
    answer(machine, sleeper);
  };
  if (sleeper.state === 'asleep' && sleeper.frame.pause === 'start' && wake !== 'next') sleeper.state = 'done';
  if (sleeper.state === 'done') {
    if (wake === 'throw') return done(() => ends.reject(value));
    if (wake === 'next') return done(() => ends.resolve(resultOf(machine, undefined, true)));
    sleeper.state = 'awake';
    return whenSettled(machine, value, (kept) => {
      sleeper.state = 'done';
      done(() => ends.resolve(resultOf(machine, kept, true)));
    }, (reason) => {
      sleeper.state = 'done';
      done(() => ends.reject(reason));
    });
  }
  const go = (how: Wake, given: Value): void => {
    sleeper.state = 'awake';
    const said = attempt(() => machine.resume(sleeper.frame, how, given), (reason) => {
      sleeper.state = 'done';
      done(() => ends.reject(reason));
    });
    if (!said) return;
    const { pause } = sleeper.frame;
    if (pause === 'await') return whenSettled(machine, said.value, (kept) => go('next', kept), (reason) => go('throw', reason));
    sleeper.state = pause ? 'asleep' : 'done';
    done(() => ends.resolve(resultOf(machine, said.value, !pause)));
  };
  go(wake, value);
}
