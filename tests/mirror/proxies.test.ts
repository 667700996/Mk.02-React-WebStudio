/**
 * Proxies, held against those of the host. In the random programs a handler tells the truth about some things, lies about others and has
 * nothing to say about the rest. Everything that it is asked is written down, so machine and host have to ask the same questions in the same
 * order, believe the same answers and throw at the same lies.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createMachine } from '../../src/mirror/machine/builtins/all.ts';
import { addProxies } from '../../src/mirror/machine/builtins/proxies.ts';
import { typeOf } from '../../src/mirror/machine/convert.ts';
import { createProgram } from '../../src/mirror/machine/program.ts';
import { forAll, type Gen } from '../support/property.ts';

const shown = (value: unknown, type: string) => (type === 'function' || (type === 'object' && value) ? type : type === 'string' ? JSON.stringify(value) : String(value));

function inMachine(text: string): string[] {
  const machine = createMachine(1_000_000);
  addProxies(machine);
  const lines: string[] = [];
  machine.globals.put('log', machine.native('log', 0, (_, __, args) => void lines.push(args.map((value) => shown(value, typeOf(value))).join(' '))));
  createProgram(machine, { resolve: (name) => name, read: () => text }).start('main');
  return lines;
}
function inHost(text: string): string[] {
  const lines: string[] = [];
  new Function('log', `'use strict'; ${text}`)((...args: unknown[]) => void lines.push(args.map((value) => shown(value, typeof value)).join(' ')));
  return lines;
}
const TOOLS = `
const attempt = (run) => { try { log(run()); } catch (error) { log('thrown', error.name); } };
const fields = ['value', 'writable', 'get', 'set', 'enumerable', 'configurable'];
const tell = (how) => { if (!how) return how; for (const field of fields) if (field in how) log('  ', field, how[field]); return 'told'; };
const list = (names) => { for (const name of names) log('  ', name); return 'listed'; };
const ways = {
  apply: (target, self, args) => Reflect.apply(target, self, args),
  isExtensible: (target) => Object.isExtensible(target),
  preventExtensions: (target) => { Object.preventExtensions(target); return true; },
};
const honest = (name) => (target, ...args) => {
  log(name, args[0], args[1], args[2]);
  if (name === 'defineProperty') tell(args[1]);
  return (ways[name] ?? Reflect[name])(target, ...args);
};
const wrong = (name, answer) => (target, ...args) => { log(name, args[0], args[1]); return answer; };
`;
const agree = (text: string) => assert.deepEqual(inMachine(TOOLS + text), inHost(TOOLS + text));

const NAMES = ['a', 'b', '3', 'fixed', 'loose', 'read', 'wrote', 'both', 'none'];
const TRAPS = ['get', 'set', 'has', 'deleteProperty', 'getOwnPropertyDescriptor', 'defineProperty', 'ownKeys', 'getPrototypeOf', 'setPrototypeOf', 'isExtensible', 'preventExtensions', 'apply', 'construct'];
const VALUES = ['undefined', 'null', 'true', 'false', '1', '7', '8', '"two"', '{}', 'Object.prototype', '() => 1'];
const ANSWERS: Record<string, string[]> = {
  ownKeys: ['["a", "b"]', '["a", "a"]', '[5]', '{ length: 1, 0: "fixed" }', '["fixed", "loose", "read", "wrote"]', '["a", "b", "3", "fixed", "loose", "read", "wrote", "both"]', '["3", "fixed", "loose", "read", "wrote", "new", Symbol.iterator]'],
  getOwnPropertyDescriptor: ['{ value: 7 }', '{ value: 7, writable: true }', '{ value: 8, writable: true }', '{ value: 1, configurable: true }', '{ value: 1, writable: true, enumerable: true, configurable: true }', '{ get() {}, configurable: true }', '{ get: 5 }', '{ enumerable: true, configurable: true }'],
};

/** `isFull`: also everything that Object and Reflect do to an object in more than one step. */
const program = (isFull: boolean): Gen<string> => (random) => {
  const upTo = (n: number) => Math.floor(random() * n);
  const pick = <T>(from: readonly T[]): T => from[upTo(from.length)];
  const name = () => pick(NAMES);
  const value = () => pick(VALUES);
  const key = () => JSON.stringify(name());
  const handler = (isHonest: boolean) => `{ ${TRAPS.flatMap((trap) => {
    const chance = random();
    const answers = ANSWERS[trap];
    if (chance < 0.3) return [];
    return `${trap}: ${isHonest || chance < 0.75 ? `honest('${trap}')` : chance > 0.98 ? value() : `wrong('${trap}', ${answers && random() < 0.85 ? pick(answers) : value()})`}`;
  }).join(', ')} }`;
  const how = () => `{ ${['value', 'writable', 'enumerable', 'configurable'].filter(() => random() < 0.5).map((each) => `${each}: ${each === 'value' ? value() : pick(['true', 'false'])}`).join(', ')} }`;
  const plain = [
    () => `proxy[${key()}]`, () => `${key()} in proxy`, () => `delete proxy[${key()}]`,
    () => `Reflect.get(proxy, ${key()}, other)`, () => `Reflect.set(proxy, ${key()}, ${value()})`, () => `Reflect.set(proxy, ${key()}, ${value()}, other)`,
    () => `Reflect.deleteProperty(proxy, ${key()})`, () => `tell(Object.getOwnPropertyDescriptor(proxy, ${key()}))`, () => 'list(Reflect.ownKeys(proxy))',
    () => 'Object.getPrototypeOf(proxy) === Object.prototype', () => 'Object.isExtensible(proxy)', () => 'proxy instanceof Object', () => `Object.hasOwn(proxy, ${key()})`,
    () => `Object.create(proxy)[${key()}]`, () => `Object.create(proxy)[${key()}] = ${value()}`, () => `${key()} in Object.create(proxy)`, () => 'Object.prototype.isPrototypeOf(proxy)',
    () => 'typeof proxy', () => 'proxy(1, 2)', () => 'proxy.call(other, 1)', () => 'typeof new proxy(1)', () => 'new (class extends proxy {})().own',
  ];
  const long = [
    () => `proxy[${key()}] = ${value()}`,
    () => `tell(Object.defineProperty(proxy, ${key()}, ${how()}))`, () => `Reflect.defineProperty(proxy, ${key()}, ${how()})`, () => 'list(Object.keys(proxy))',
    () => `Object.setPrototypeOf(proxy, ${pick(['null', 'Object.prototype', 'other'])}) === proxy`, () => `Reflect.setPrototypeOf(proxy, ${pick(['null', 'Object.prototype', 'other', 'target'])})`,
    () => 'Object.preventExtensions(proxy) === proxy', () => 'Reflect.preventExtensions(proxy)', () => 'Reflect.isExtensible(proxy)', () => 'list(Object.keys({ ...proxy }))',
  ];
  const target = pick(['{ a: 1, b: "two", 3: 3 }', '{ a: 1, b: "two", 3: 3 }', '["zero", 1]', 'function (x) { log("called", this === other, x, new.target === proxy); }', 'class { own = 5; constructor(x) { log("made", x, new.target === proxy); } }', '() => "arrow"']);
  const nested = isFull && random() < 0.2 ? `new Proxy(target, ${handler(true)})` : 'target';
  return `
    const other = { a: 'other' }; const target = ${target};
    Object.defineProperty(target, 'fixed', { value: 7 }); Object.defineProperty(target, 'loose', { value: 8, writable: true });
    Object.defineProperty(target, 'read', { get() { log('read', this === proxy); return 9; } }); Object.defineProperty(target, 'wrote', { set(value) { log('wrote', this === proxy, value); } });
    Object.defineProperty(target, 'both', { get: () => 1, set() {}, configurable: true });
    ${random() < 0.35 ? 'Object.preventExtensions(target);' : ''}
    const proxy = new Proxy(${nested}, ${handler(false)});
    ${Array.from({ length: 1 + upTo(8) }, () => `attempt(() => ${pick(isFull && random() < 0.5 ? long : plain)()});`).join('\n')}
    list(Reflect.ownKeys(target)); for (const name of ['a', 'fixed', 'loose']) tell(Object.getOwnPropertyDescriptor(target, name));`;
};

test('random handlers are asked and believed as they are in the host', () => {
  forAll(program(false), agree, { runs: 800 });
});

test('the same for what Object and Reflect do in several steps', () => {
  forAll(program(true), agree, { runs: 800 });
});

const CASES: Record<string, string> = {
  'a proxy that was revoked answers nothing any more': `
    const { proxy, revoke } = Proxy.revocable({ a: 1 }, {}); const turn = Proxy.revocable(function () {}, {});
    log(proxy.a, revoke.length, revoke(), revoke(), typeof turn.revoke()); log(typeof proxy, typeof turn.proxy);
    attempt(() => proxy.a); attempt(() => { proxy.a = 1; }); attempt(() => 'a' in proxy); attempt(() => delete proxy.a); attempt(() => Reflect.ownKeys(proxy)); attempt(() => Object.getPrototypeOf(proxy));
    attempt(() => Object.isExtensible(proxy)); attempt(() => turn.proxy()); attempt(() => new turn.proxy()); attempt(() => typeof new Proxy(proxy, {}));
    attempt(() => Object.setPrototypeOf(proxy, null)); attempt(() => Object.preventExtensions(proxy)); attempt(() => Object.defineProperty(proxy, 'a', { value: 1 }));`,
  'what Object does to a proxy comes to the object behind': `
    const target = { a: 1, b: 2 }; const line = { far: 'yes' }; const proxy = new Proxy(target, {});
    for (const name in proxy) log(name, proxy[name]); for (const [name, value] of Object.entries({ ...proxy, c: 3 })) log(name, value);
    log(Object.setPrototypeOf(proxy, line) === proxy, Object.getPrototypeOf(target) === line, proxy.far); for (const name in proxy) log(name);
    Object.defineProperty(proxy, 'd', { value: 4, enumerable: true }); log(target.d, Object.isFrozen(proxy)); Object.freeze(proxy); log(Object.isFrozen(target), Object.isFrozen(proxy), Object.isExtensible(target));
    attempt(() => { proxy.a = 5; }); attempt(() => Object.setPrototypeOf(proxy, null)); attempt(() => Object.setPrototypeOf(new Proxy({}, { setPrototypeOf: () => false }), null)); attempt(() => typeof Object.preventExtensions(new Proxy({}, { preventExtensions: () => false })));
    attempt(() => typeof Object.preventExtensions(new Proxy({}, { preventExtensions: () => true })));
    attempt(() => typeof Object.setPrototypeOf(new Proxy(Object.preventExtensions({}), { setPrototypeOf: () => true }), line));`,
  'classes, lists and private names behind a proxy': `
    class Point { #x = 1; y = 2; static made = 0; constructor() { Point2.made++; } x() { return this.#x; } static isOne(value) { return #x in value; } }
    const Point2 = Point; const Watched = new Proxy(Point, { construct(target, args, made) { log('made', made === Watched); return new Proxy(Reflect.construct(target, args, made), {}); } });
    const one = new Watched(); log(one instanceof Point, one instanceof Watched, one.y, Point.made, Point.isOne(one)); attempt(() => one.x()); attempt(() => Watched());
    class Base { constructor() { return new Proxy(this, { defineProperty(target, key, how) { log('define', key, how.value, how.writable, how.enumerable, how.configurable); return Reflect.defineProperty(target, key, how); } }); } }
    class Child extends Base { z = 3; #own = 4; own() { return this.#own; } } const child = new Child(); log(child.z, child.own());
    const row = new Proxy([1, 2], { set(target, key, value, self) { log('set', key, value); return Reflect.set(target, key, value, self); } });
    row[2] = 3; row.length = 1; log(row.length, row[1], Object.prototype.toString.call(row)); for (const x of row) log(x);
    const tuned = new Proxy((...args) => args.length, {}); log(tuned(1, 2), tuned.call(null, 1), tuned.bind(null, 1)(), tuned.length, tuned.name); attempt(() => new tuned());`,
  'nobody finds a property where another object had it': `
    const read = (value) => value.toString; const plain = {}; for (let i = 0; i < 3; i++) read(plain);
    log(read(new Proxy({}, { get: () => 'asked' })), read(plain) === Object.prototype.toString);
    const write = (value) => { value.a = 1; }; for (let i = 0; i < 3; i++) write({ a: 0 }); write(new Proxy({ a: 0 }, { set(target, key) { log('asked', key); return true; } }));`,
  'a proxy needs two objects and `new`': `
    attempt(() => Proxy({}, {})); attempt(() => new Proxy(1, {})); attempt(() => new Proxy({})); attempt(() => Proxy.revocable({}, null));
    log(Proxy.name, Proxy.length, 'prototype' in Proxy, Proxy.revocable.length); attempt(() => new Proxy({}, { get: 5 }).a); attempt(() => new Proxy({}, { get: null }).a);`,
};
for (const [name, text] of Object.entries(CASES)) test(name, () => agree(text));
