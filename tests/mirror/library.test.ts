/**
 * Whether it is known of every built-in function what it changes. All of them are called on things of every kind and with arguments of
 * every kind. Where something looks different afterwards, its mark has to lead to an event of that call, or whoever reads from it later
 * would be told that nobody had touched it.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createMachine } from '../../src/mirror/machine/builtins/all.ts';
import { Row, Store } from '../../src/mirror/machine/builtins/memory.ts';
import { Thrown } from '../../src/mirror/machine/frame.ts';
import { createProgram } from '../../src/mirror/machine/program.ts';
import { Accessor, Func, List, Native, Obj, type Value } from '../../src/mirror/machine/values.ts';
import { eachIn } from '../../src/mirror/why/marks.ts';
import { Tracer } from '../../src/mirror/why/tracer.ts';

/** Everything that can be seen of a thing, as text. */
function look(value: unknown, seen = new Map<Obj, number>()): string {
  if (value instanceof Native || value instanceof Func) return 'function';
  if (value instanceof Accessor) return 'asked';
  if (value instanceof Map) return [...value].map((pair) => pair.map((each) => look(each, seen)).join('>')).join();
  if (!(value instanceof Obj)) {
    // What the machine keeps for itself about a thing. Where that leads to the machine, it is a function that waits.
    const isSimple = typeof value === 'object' && value !== null && Object.values(value).every((each) => typeof each !== 'object' || each instanceof Obj);
    return isSimple ? Object.values(value).map((each) => (each instanceof Obj ? 'thing' : String(each))).join() : String(value);
  }
  const known = seen.get(value);
  if (known !== undefined) return `#${known}`;
  seen.set(value, seen.size);
  const parts = [value.kind, value.isOpen, ...value.shape.names.map((name, i) => `${String(name)} ${value.shape.flags[i]} ${look(value.values[i], seen)}`)];
  if (value instanceof List) parts.push(value.isLoose, ...value.items.map((each) => look(each, seen)));
  const store = value instanceof Store ? value : value instanceof Row ? value.store : (value.inner as { store?: Store } | undefined)?.store;
  parts.push(store ? store.bytes.detached ? 'gone' : String(new Uint8Array(store.bytes)) : look(value.inner, seen));
  return `{${parts.join(';')}}`;
}

/** What is known of its past. */
function known(object: Obj): string {
  const ids: number[] = [];
  eachIn(object, (id) => ids.push(id));
  return ids.join();
}

/** One of each kind, made anew for every call. */
const THINGS = `[
  () => [3, 1, 2], () => new Map([[1, 2], ['a', 3]]), () => new Set([1, 2, 3]), () => new Int32Array([3, 1, 2]), () => ({ a: 1, b: 2 }), () => new Date(5), () => /a/g,
  () => new ArrayBuffer(16, { maxByteLength: 32 }), () => new DataView(new ArrayBuffer(16)), () => 'text', () => 5, () => new Map([[1, 2]]).entries(), () => [1, 2].values(),
  () => new WeakMap(), () => new WeakSet(), () => new Error('x'), () => (function* () { yield 1; yield 2; })(),
]`;
const GIVEN = `[
  () => [], () => [0], () => [1, 7, 9], () => [[5, 6, 7]], () => [[5, 6, 7], 1], () => [(x) => x], () => ['a', { value: 5 }], () => ['constructor', 1],
  () => [{ a: 1 }, 'a', { value: 5 }], () => [{ q: 1 }, { a: 7 }], () => [new Int32Array([3, 1, 2]), 0, 5], () => [new Int32Array([3, 1, 2]), 0, 3, 9], () => ['aaa'],
  () => [{ a: 1 }, { c: { value: 1 } }], () => [{ a: 1 }, null], () => [{ a: 1, c: 2 }, 'c'], () => [{}, 1],
]`;

test('whatever a built-in function changes, its mark says so', () => {
  const machine = createMachine(1e9);
  machine.follower = new Tracer(machine);

  const functions = new Map<Native, string>();
  const reached = new Set<Obj>();
  const reach = (value: unknown, path: string) => {
    if (value instanceof Accessor) {
      reach(value.get, `${path} (read)`);
      reach(value.set, `${path} (written)`);
    }
    if (!(value instanceof Obj) || reached.has(value)) return;
    reached.add(value);
    if (value instanceof Native) functions.set(value, path);
    value.shape.names.forEach((name, i) => reach(value.values[i], `${path}.${String(name)}`));
    reach(value.proto, `${path} (behind)`);
  };
  for (const [name, value] of Object.entries(machine.realm)) reach(value, name);
  reach(machine.globals, 'everywhere');

  const silent = new Set<string>();
  const changers = new Set<string>();
  machine.globals.put('each', machine.native('each', 2, (_, __, [things, given]) => {
    const makers = (list: Value) => ((list as List).items as Value[]).map((make) => () => machine.call(make, undefined, []));
    for (const [turn, path] of functions) for (const makeThing of makers(things)) {
      for (const makeGiven of makers(given)) {
        const self = makeThing();
        const values = (makeGiven() as List).items as Value[];
        const near = [self, ...values].filter((each) => each instanceof Obj);
        const before = near.map((each) => look(each));
        const marks = near.map(known);
        try {
          machine.call(turn, self, values);
        } catch {
          // Most of them do not want to be called like this.
        }
        near.forEach((each, k) => {
          if (look(each) === before[k]) return;
          changers.add(path);
          if (known(each) === marks[k]) silent.add(`${path} on ${each.kind}`);
        });
      }
    }
    isDone = true;
    return undefined;
  }));
  let isDone = false;
  try {
    createProgram(machine, { resolve: (name) => name, read: () => `each(${THINGS}, ${GIVEN});` }).start('main');
  } catch (error) {
    // Some of these calls have put something off, and what is no function cannot be called later either.
    if (!(error instanceof Thrown) || !isDone) throw error;
  }
  assert.deepEqual([...silent], []);
  assert.ok(functions.size > 480 && changers.size > 60, `${changers.size} of ${functions.size} functions change something`);
});
