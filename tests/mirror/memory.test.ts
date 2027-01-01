/**
 * Typed arrays, their memory and the views on it, held against those of the host. The same text is run by the machine and by the host,
 * and both have to say the same, number for number and mistake for mistake. Most of these programs are random: they lay rows of all kinds
 * over the same few bytes, write into them what does not fit, and shrink or take away the memory while somebody is still looking at it.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createMachine } from '../../src/mirror/machine/builtins/all.ts';
import { addMemory } from '../../src/mirror/machine/builtins/memory.ts';
import { createProgram } from '../../src/mirror/machine/program.ts';
import { forAll, type Gen } from '../support/property.ts';

/** A value as a text that hides nothing. What an object holds is for the program to say. */
const shown = (value: unknown) => (typeof value === 'object' && value ? 'object' : typeof value === 'function' ? 'function'
  : typeof value === 'bigint' ? `${value}n` : Object.is(value, -0) ? '-0' : typeof value === 'string' ? JSON.stringify(value) : String(value));

function inMachine(text: string): string[] {
  const machine = createMachine(3_000_000);
  addMemory(machine);
  const lines: string[] = [];
  machine.globals.put('log', machine.native('log', 0, (_, __, args) => void lines.push(args.map(shown).join(' '))));
  createProgram(machine, { resolve: (name) => name, read: () => text }).start('main');
  return lines;
}
function inHost(text: string): string[] {
  const lines: string[] = [];
  new Function('log', `'use strict'; ${text}`)((...args: unknown[]) => void lines.push(args.map(shown).join(' ')));
  return lines;
}
/** What a program calls to show a row with all its numbers, or the name of what was thrown. */
const TOOLS = `
const show = (value) => {
  if (!ArrayBuffer.isView(value) || value instanceof DataView) return log(value);
  log(value[Symbol.toStringTag], value.length, value.byteLength, value.byteOffset);
  for (let i = 0; i < value.length; i++) log(value[i]);
};
const attempt = (run) => { try { show(run()); } catch (error) { log('thrown', error.name); } };
`;
const agree = (text: string) => assert.deepEqual(inMachine(TOOLS + text), inHost(TOOLS + text));

const KINDS = ['Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array', 'BigInt64Array', 'BigUint64Array'];
const PLACES = ['0', '1', '2', '3', '5', '8', '-1', '-2', '-4', '1.5', '-0.5', 'undefined', 'NaN', 'Infinity', '-Infinity', '"2"', 'null', 'spoken(1)'];
const NUMBERS = ['0', '-0', '1', '-1', '2.5', '0.1', '127.5', '128', '255', '256.5', '-129', '65536', '2147483648', '-4294967297', '1e20', '1e39', 'NaN', 'Infinity', '"7"', '"x"', 'null', 'undefined', 'true', 'spoken(3)'];
const BIGS = ['0n', '1n', '-1n', '255n', '9223372036854775808n', '-9223372036854775809n', '36893488147419103233n', '"12"', 'true', 'spoken(4n)'];

/** A few steps over four rows, two pieces of memory and a view, each of which may fail and leaves everything as the standard says. */
const program: Gen<string> = (random) => {
  const upTo = (n: number) => Math.floor(random() * n);
  const pick = <T>(from: readonly T[]): T => from[upTo(from.length)];
  const place = () => pick(PLACES);
  /** For two methods in which V8 12 does not do what the standard says: `with` looks at the place last, and `fill` forgets its end without a start. */
  const quiet = () => pick(PLACES.slice(0, -1));
  const row = () => `r${upTo(4)}`;
  const number = () => pick(random() < 0.4 ? BIGS : NUMBERS);
  const several = () => Array.from({ length: upTo(5) }, number).join(', ');
  const some = (most: number, each: () => string) => Array.from({ length: upTo(most + 1) }, each).join(', ');
  const memory = () => `m${upTo(2)}`;
  const turn = () => pick(['(x) => x', '(x) => -x', '(x, i) => i', '(x, i, all) => all[all.length - 1 - i]', '(x) => x + x', '5', '(x) => { throw { name: x }; }', '(x) => { m0.resize(3); return x; }']);
  const judge = () => pick(['(x) => x > 1', '(x, i) => i % 2', '(x, i, all) => x === all[0]', 'function () { return this; }, 1', 'undefined', '(x) => { m0.resize(6); return true; }']);
  const order = () => pick(['', '(x, y) => (x < y ? 1 : x > y ? -1 : 0)', '(x, y) => (x < y ? -1 : 1)', '() => NaN', 'null', '() => ({ valueOf: () => -1 })', 'undefined']);
  const type = () => pick(KINDS).replace('Array', '').replace('Clamped', '');
  const steps: (() => string)[] = [
    () => `new ${pick(KINDS)}(${memory()}, ${some(2, place)})`,
    () => `new ${pick(KINDS)}(${memory()}, ${pick(['0', '8'])})`,
    () => `new ${pick(KINDS)}([${several()}])`,
    () => `new ${pick(KINDS)}(${pick([row(), place(), `{ length: 2, 1: ${number()} }`, '(function* () { yield 1; yield 2n; })()'])})`,
    () => `${pick(KINDS)}.${pick([`of(${several()})`, `from([${several()}], ${turn()})`, `from(${row()})`])}`,
    () => `${row()}.subarray(${some(2, place)})`,
    () => `${row()}.slice(${some(2, place)})`,
    () => `${row()}.map(${turn()})`,
    () => `${row()}.filter(${judge()})`,
    () => `${row()}.with(${quiet()}, ${number()})`,
    () => `${row()}.${pick(['sort', 'toSorted'])}(${order()})`,
    () => `${row()}.${pick(['reverse', 'toReversed'])}()`,
    () => `${row()}.fill(${[number(), pick(['', quiet(), `${pick(['0', '1', '-3'])}, ${place()}`])].filter(Boolean).join(', ')})`,
    () => `${row()}.copyWithin(${some(3, place)})`,
  ];
  const looks: (() => string)[] = [
    () => `${row()}[${pick([...PLACES, '"-0"', '"1e3"', '"length"'])}]`,
    () => `${row()}[${place()}] = ${number()}`,
    () => `delete ${row()}[${place()}]`,
    () => `${place()} in ${row()}`,
    () => `${row()}.at(${place()})`,
    () => `${row()}.${pick(['indexOf', 'lastIndexOf', 'includes'])}(${[number(), some(1, place)].filter(Boolean).join(', ')})`,
    () => `${row()}.join(${pick(['', '"-"', 'undefined', 'null'])})`,
    () => `${row()}.toString()`,
    () => `${row()}.${pick(['some', 'every', 'find', 'findIndex', 'findLast', 'findLastIndex', 'forEach'])}(${judge()})`,
    () => `${row()}.${pick(['reduce', 'reduceRight'])}((sum, x, i) => sum + x + x${pick(['', ', 0', ', ""', ', 1n'])})`,
    () => `${row()}.set(${pick([row(), `[${several()}]`, `{ length: 2, 0: ${number()} }`])}, ${place()})`,
    () => `{ for (const x of ${row()}) log(x); for (const [i, x] of ${row()}.entries()) log(i, x); for (const i in ${row()}) log(i); }`,
    () => `{ const names = Object.getOwnPropertyNames(${row()}); for (const name of names) log(name); }`,
    () => `Reflect.defineProperty(${row()}, ${place()}, { value: ${number()}${pick(['', ', writable: false', ', configurable: false', ', enumerable: true'])} })`,
    () => `v.get${type()}(${some(2, place)})`,
    () => `v.set${type()}(${[place(), number(), pick(['', 'true', '0'])].filter(Boolean).join(', ')})`,
    () => `Atomics.${pick(['load', 'store', 'add', 'sub', 'and', 'or', 'xor', 'exchange', 'compareExchange', 'notify'])}(${row()}, ${place()}, ${number()}, ${number()})`,
  ];
  const changes: (() => string)[] = [
    () => `m0.resize(${pick(['0', '3', '8', '12', '24', '32', '33', '-1'])})`,
    () => `(m0 = m0.${pick(['transfer', 'transferToFixedLength'])}(${pick(['', '12', '40'])})) && m0.resizable`,
    () => `(m1 = m1.slice(${some(2, place)})).byteLength`,
    () => `(v = new DataView(${memory()}, ${some(2, place)})).byteLength`,
    () => `(m0 = new ArrayBuffer(${pick(['16', '24'])}, { maxByteLength: ${pick(['24', '32', 'undefined', '8'])} })).maxByteLength`,
    () => `v.byteLength + v.byteOffset`,
    () => `${memory()} === ${row()}.buffer && ${memory()}.detached`,
  ];
  const lines = Array.from({ length: 2 + upTo(12) }, () => {
    const chance = random();
    return chance < 0.5 ? `attempt(() => (${row()} = ${pick(steps)()}));` : chance < 0.88 ? look(pick(looks)()) : `attempt(() => ${pick(changes)()}); show(r0); show(r1);`;
  });
  return `
    const spoken = (value) => ({ valueOf() { log('asked'); return value; } });
    let m0 = new ArrayBuffer(16, { maxByteLength: 32 }); let m1 = new ArrayBuffer(24); let v = new DataView(m1, 2);
    let r0 = new Uint8Array(m0); let r1 = new Int16Array(m0, 2, 5); let r2 = new Float32Array(m1); let r3 = new BigInt64Array(m1, 8);
    ${lines.join('\n')}
    show(r0); show(r1); show(r2); show(r3);`;
};
const look = (text: string) => `attempt(() => ${text.startsWith('{ ') ? text : `(${text})`});`;

test('random programs find in their rows, views and pieces of memory what they find in those of the host', () => {
  forAll(program, agree, { runs: 600 });
});

test('everything has the name, the length and the rights that it has in the host', () => {
  const names = [...KINDS, 'ArrayBuffer', 'SharedArrayBuffer', 'DataView'];
  const text = `
    const walk = (title, target) => {
      for (const key of Reflect.ownKeys(target)) {
        const { value, get, writable, enumerable, configurable } = Object.getOwnPropertyDescriptor(target, key);
        const turn = get ?? value;
        log(title, key, typeof turn, turn?.name, typeof turn === 'function' ? turn.length : turn, typeof get, writable, enumerable, configurable);
      }
    };
    const parent = Object.getPrototypeOf(Int8Array);
    for (const each of [parent, ${names.join(', ')}]) {
      walk(each.name, each);
      walk(each.name + ' behind', each.prototype);
      log(each.name, Object.getPrototypeOf(each) === parent, Object.getPrototypeOf(each.prototype) === parent.prototype);
    }
    walk('Atomics', Atomics);`;
  // A program here is alone, so there is nobody it could wait for.
  const known = (lines: string[]) => lines.filter((line) => !/^"Atomics" "wait/.test(line)).sort();
  assert.deepEqual(known(inMachine(text)), known(inHost(text)));
});

const CASES: Record<string, string> = {
  'a class of the program gets its own kind back': `
    class Vector extends Float32Array { sum() { let sum = 0; for (const x of this) sum += x; return sum; } }
    const one = new Vector([1, 2, 3.5]);
    for (const made of [one, one.map((x) => x * 2), one.filter((x) => x > 1), one.slice(1), one.subarray(1, 2), Vector.from([4]), Vector.of(5, 6)]) log(made instanceof Vector, made.sum(), made.length);
    log(one.toSorted() instanceof Vector, one.toReversed() instanceof Vector, one.with(0, 1) instanceof Vector);
    one.subarray(1)[0] = 9; log(one[1]); one.slice(1)[0] = 7; log(one[1]);`,
  'a class may name another for its results': `
    class Wide extends Int8Array { static get [Symbol.species]() { return Float64Array; } }
    const one = new Wide([1, 2, 3]);
    show(one.map((x) => x / 2)); show(one.slice(1)); show(one.filter((x) => x > 1)); attempt(() => one.subarray(1));
    for (const other of [undefined, null, 5, {}, BigInt64Array, function () { return new Int8Array(1); }, function () { return {}; }, Uint8Array]) {
      attempt(() => { const row = new Int8Array([1, 2, 300]); row.constructor = { [Symbol.species]: other }; return row.slice(); });
    }
    attempt(() => { const row = new Int8Array(2); row.constructor = undefined; return row.map(() => 5); });
    attempt(() => { const row = new Int8Array(2); row.constructor = 5; return row.map(() => 5); });
    class Memory extends ArrayBuffer {}
    log(new Memory(4).slice(1) instanceof Memory, new Memory(4).slice(1).byteLength, ArrayBuffer[Symbol.species] === ArrayBuffer);
    attempt(() => { const memory = new ArrayBuffer(8); memory.constructor = { [Symbol.species]: function () { return memory; } }; return memory.slice(); });
    attempt(() => { const memory = new ArrayBuffer(8); memory.constructor = { [Symbol.species]: function () { return new ArrayBuffer(2); } }; return memory.slice(); });
    const source = new Uint8Array([1, 2, 3, 4]).buffer; const target = new ArrayBuffer(6);
    source.constructor = { [Symbol.species]: function (size) { log(size); return target; } };
    log(source.slice(1, 3) === target); show(new Uint8Array(target));`,
  'names that are numbers belong to the row alone': `
    const row = new Uint8Array([1, 2]);
    Object.setPrototypeOf(row, { 1: 'one', 5: 'five', '-1': 'below', '1.5': 'between', NaN: 'none', word: 'yes', Infinity: 'most', '1e3': 'odd' });
    log(row[1], row[5], row['-1'], row[1.5], row.NaN, row.Infinity, row.word, row['1e3'], 5 in row, 'NaN' in row, 'word' in row, '1e3' in row);
    row.word = 'mine'; row[7] = 1; row['-0'] = 1; row.NaN = 1;
    for (const key of Object.keys(row)) log(key);
    log(delete row.word, row.word, Reflect.deleteProperty(row, 0), Reflect.deleteProperty(row, 9), Reflect.deleteProperty(row, 'NaN'));
    const child = Object.create(row); child[0] = 300; child[9] = 300; child.other = 5;
    log(Object.hasOwn(child, 0), child[0], Object.hasOwn(child, 9), child[9], child.other, row[0]);
    log(Reflect.set({}, 0, '77', row), row[0], Reflect.set(row, 1, 5, {}), Reflect.set(row, 1, 5, 5), row[1], Reflect.set(row, 9, 5, {}));
    attempt(() => Object.defineProperty(row, 0, { value: 9 })); attempt(() => Object.defineProperty(row, 0, { get() {} })); attempt(() => Object.defineProperty(row, 2, { value: 9 }));
    log(Object.getOwnPropertyDescriptor(row, 0).value, Object.getOwnPropertyDescriptor(row, 2), Object.isFrozen(row), Object.isFrozen(new Uint8Array(0)));`,
  'functions of the program are told everything and may be wrong': `
    const row = new Int16Array([3, 1, 2]);
    for (const name of ['forEach', 'some', 'every', 'find', 'findIndex', 'findLast', 'findLastIndex', 'map', 'filter']) {
      attempt(() => row[name](function (x, i, all) { log(name, this, x, i, all === row); return false; }, 'this'));
      for (const wrong of [undefined, null, 5, {}]) attempt(() => row[name](wrong));
      attempt(() => row[name].call([1], () => 1));
    }
    attempt(() => row.reduce((...all) => { log(all.length, all[0], all[1], all[2], all[3] === row); return all[0]; }, undefined));
    log(new Int8Array().includes(undefined), new Int8Array().indexOf(undefined), new Int8Array().lastIndexOf(0));
    attempt(() => row.reduceRight((sum, x) => sum + '/' + x)); attempt(() => new Int8Array().reduce(() => 1)); attempt(() => new Int8Array().reduce(() => 1, 'first'));
    attempt(() => row.sort((a, b) => { throw { name: 'stopped' }; })); show(row);
    Int8Array.from({ length: 2, 0: 5, 1: 6 }, function (x, i) { log(this, x, i); return x; }, 'self');
    attempt(() => Int8Array()); attempt(() => new (Object.getPrototypeOf(Int8Array))()); attempt(() => Int8Array.from.call({}, [])); attempt(() => Int8Array.of.call(Object, 1));
    attempt(() => Int8Array.from(5)); attempt(() => Int8Array.from(null)); attempt(() => Int8Array.from([], 5)); attempt(() => ArrayBuffer(5)); attempt(() => DataView(new ArrayBuffer(1))); attempt(() => new DataView({}));`,
  'rows are gone through like lists': `
    const row = new BigUint64Array([1n, 2n]);
    log(Object.getPrototypeOf(row.values()) === Object.getPrototypeOf([].values()), row[Symbol.iterator] === row.values, Object.prototype.toString.call(row), Object.prototype.toString.call(row.keys()));
    const [first, ...rest] = row; log(first, rest.length, rest[0]);
    const walk = row.entries(); walk.next(); const { value, done } = walk.next(); log(value.length, value[0], value[1], done, walk.next().done, walk.next().value);
    const memory = new ArrayBuffer(4, { maxByteLength: 8 }); const grown = new Uint8Array(memory); let count = 0;
    for (const x of grown) { if (count++ === 2) memory.resize(6); } log(count);
    attempt(() => { for (const x of grown) memory.transfer(); });
    log(ArrayBuffer.isView(row), ArrayBuffer.isView(new DataView(new ArrayBuffer(1))), ArrayBuffer.isView([]), ArrayBuffer.isView());`,
  'shared memory grows and never shrinks': `
    const memory = new SharedArrayBuffer(4, { maxByteLength: 12 }); const row = new Int32Array(memory);
    log(memory.growable, memory.byteLength, memory.maxByteLength, row.length); memory.grow(8); log(row.length, row.subarray(1).length); memory.grow(12); log(row.length);
    attempt(() => memory.grow(4)); attempt(() => memory.grow(16)); attempt(() => new SharedArrayBuffer(4).grow(8)); attempt(() => memory.resize(8));
    attempt(() => Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'byteLength').get.call(memory));
    log(Atomics.store(row, 0, -0), Atomics.add(row, 0, 5.9), Atomics.load(row, 0), Atomics.compareExchange(row, 0, 5, 7), row[0], Atomics.notify(row, 0), Atomics.isLockFree(4));
    log(memory.slice(0, 4).byteLength, memory.slice(0, 4) instanceof SharedArrayBuffer, new Int32Array(memory).buffer === memory);`,
};
for (const [name, text] of Object.entries(CASES)) test(name, () => agree(text));
