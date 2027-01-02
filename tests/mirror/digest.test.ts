/**
 * Whether there is the same in two things. Each pair is made by the machine, and is the same or is not, as a reader of both lines can say.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createMachine } from '../../src/mirror/machine/builtins/all.ts';
import { createProgram } from '../../src/mirror/machine/program.ts';
import { List, type Obj } from '../../src/mirror/machine/values.ts';
import { createLooks } from '../../src/mirror/whatif/digest.ts';

const machine = createMachine(1e7);
const made = (code: string) => createProgram(machine, { resolve: (name) => name, read: () => `export default ${code};` }).start(code).get(machine, 'default') as Obj;

const digestOf = (thing: Obj) => createLooks().of(thing);

test('two things have the same number if there is the same in them, and only then', () => {
  const ROUND = '(() => { const a = [1]; a.push(a); return a; })()';
  const same: [string, string][] = [
    ['[1, "a", null]', '[1, "a", null].slice()'], ['({ a: 1, b: [2] })', 'Object.assign({ a: 1 }, { b: [2] })'], [ROUND, `(${ROUND})`],
    // It is another list, and nobody could tell which is which by what is in them.
    ['(() => { const a = [1]; return [a, a.slice()]; })()', '(() => { const a = [1]; return [a.slice(), a]; })()'],
    ['[Symbol("s")]', '[Symbol("s")]'], ['new Map([[1, {}]])', 'new Map().set(1, {})'], ['/a/g', 'new RegExp("a", "g")'], ['Math.max', 'Math.max'],
  ];
  for (const [one, other] of same) assert.equal(digestOf(made(one)), digestOf(made(other)), `${one} and ${other}`);

  const different: [string, string][] = [
    ['[1, 2]', '[2, 1]'], ['[0]', '[-0]'], ['["1"]', '[1]'], ['[undefined]', '[, ]'], ['[[1], 2]', '[[1, 2]]'], ['({ a: 1 })', '({ b: 1 })'], ['[null]', '["null"]'],
    ['({ a: 1 })', 'Object.defineProperty({}, "a", { value: 1 })'], ['({ a: 1 })', '({ get a() { return 1; } })'], ['[7n]', '[7]'],
    // The second list is in it twice, or there are two of them.
    ['(() => { const a = []; return [a, a]; })()', '[[], []]'],
    ['new Map([[1, 2]])', 'new Map([[1, 3]])'], ['new Set([1, 2])', 'new Set([2, 1])'], ['/a/g', '/a/i'], ['/a/', '/b/'], ['new Date(1)', 'new Date(2)'], ['Object("a")', 'Object("b")'],
    ['Promise.resolve(1)', 'Promise.resolve(2)'], ['Promise.resolve()', 'new Promise(() => {})'], ['new (class { #a = 1; })', 'new (class { #a = 2; })'],
    ['Uint8Array.of(1, 2)', 'Uint8Array.of(1, 3)'], ['Uint8Array.of(1, 2).buffer', 'Uint8Array.of(1, 3).buffer'], ['new DataView(Uint8Array.of(1).buffer)', 'new DataView(Uint8Array.of(2).buffer)'],
    ['Array(3000).fill(1)', 'Array(3000).fill(1).with(1500, 2)'], ['Array(9000).fill(1)', 'Array(9000).fill(1).with(-1, 2)'], ['Math.max', 'Math.min'],
    ['2n ** 90000n', '2n ** 90000n + 1n'], ['[2n ** 100n]', '[2n ** 100n + 2n ** 40n]'], ['new DataView(new ArrayBuffer(8), 1)', 'new DataView(new ArrayBuffer(8), 2)'],
    ['new (class { })', 'new (class B { })'], ['new Error("a")', 'new RangeError("a")'], ['Object.create({ a: 1 })', 'Object.create({ a: 2 })'], ['[]', 'Object.freeze([])'],
    ['({ get a() { return 1; } })', '({ get a( ) { return 1; } })'], ['((n) => () => n)(1)', '((n) => () => n)(2)'], ['(() => 1).bind()', '(( ) => 1).bind()'], ['new Proxy([1], {})', 'new Proxy([2], {})'], ['(() => { const f = () => 1; return f; })()', '(() => { const g = 0; return () => 1; })()'], ['["x".repeat(900) + "a"]', '["x".repeat(900) + "b"]'],
  ];
  for (const [one, other] of different) assert.notEqual(digestOf(made(one)), digestOf(made(other)), `${one} and ${other}`);
  // Nobody is asked anything, not even one that stands behind a thing.
  const asked = made('(() => { const asked = []; const spy = new Proxy({}, { get: (_, name) => asked.push(name), getOwnPropertyDescriptor: (_, name) => void asked.push(name) }); return [Object.create(spy), asked]; })()') as List;
  digestOf(asked);
  assert.equal((asked.items[1] as List).items.length, 0);
  // Memory that was given away can be asked all the same.
  assert.equal(typeof digestOf(made('(() => { const a = new ArrayBuffer(8); a.transfer(); return a; })()')), 'number');
});

test('when it becomes too much work the looks get short, and it is told if something was left out', () => {
  const large = made('Array.from({ length: 100 }, (_, i) => [i, i])') as List;
  const looks = createLooks();
  const first = looks.of(large);
  assert.ok(!looks.wasCut);
  let [digest, count] = [first, 1];
  while (digest === first) [digest, count] = [looks.of(large), count + 1];
  assert.ok(count > 1000 && count < 20_000, `${count} long ones`);
  for (const each of [first, digest]) {
    assert.ok(looks.isLike(large, each));
    assert.equal(looks.wasCut, each === digest);
    const [item] = large.items;
    large.items[0] = 'other';
    assert.ok(!looks.isLike(large, each));
    large.items[0] = item;
  }
  // Of what comes later only a long look knows.
  large.items[50] = 'other';
  assert.deepEqual([looks.isLike(large, first), looks.isLike(large, digest)], [false, true]);
  // And even that does not go through everything that is very long.
  looks.of(made('Array(9000).fill(1)'));
  assert.ok(looks.wasCut);
});
