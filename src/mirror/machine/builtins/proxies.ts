/**
 * # Objects that somebody else answers for
 *
 * A proxy has nothing of its own. Whatever is done to it is told to a handler, which may answer in its own way, and what the handler does
 * not care about is done to the object behind. There are thirteen things that can be done to an object, and a name for each.
 *
 * A handler may say nearly anything, but not what would break a promise that the object behind has given. A property that can never change
 * must not seem to change, and an object that takes no more properties must not seem to get one. So each answer is held against the object
 * behind. Whether that object would allow a change is not worked out a second time: the change is tried on an empty object that has only
 * this one property.
 *
 * The machine does not ask an object for its line or whether it is open, it reads both off. A proxy therefore has something in these two
 * places that asks the handler whenever it is read.
 */

import { nameOf, toLength } from '../convert.ts';
import type { Machine } from '../frame.ts';
import {
  Accessor, ACCESSOR, CONFIGURABLE, ENUMERABLE, HIDDEN, isCallable, isConstructor, keyOf, Native, Obj, OPEN, Shape, WRITABLE,
  type Key, type Property, type Value,
} from '../values.ts';

/** What a proxy stands for. Once it has been revoked both are gone. `lay` is how a program gives a property to an object. */
type Pair = { machine: Machine; target: Obj | null; handler: Obj | null; lay: Value };
type Change = Partial<Property> & { has: number };
export const revoked = new WeakSet<Obj>();

const ALL = OPEN | ACCESSOR;
/** A name as the program sees it. */
const shown = (key: Key): Value => (typeof key === 'number' ? String(key) : key);
const isFixed = (property: Property | null): property is Property => property !== null && !(property.flags & CONFIGURABLE);

/** Tries a change on an object that has only this one property. */
function wouldFit(now: Property | null, next: Change, isOpen: boolean): boolean {
  const trial = new Obj(null);
  if (now) trial.put('it', now.value, now.flags);
  trial.isOpen = isOpen;
  return trial.define('it', next);
}

/** A change in the words of the program. It says no more than was said about it. */
function told(machine: Machine, next: Change): Obj {
  const { value, flags = 0, has } = next;
  const made = machine.object();
  const tell = (name: string, flag: number) => {
    if (has & flag) made.put(name, (flags & flag) !== 0);
  };
  if (value instanceof Accessor) {
    for (const name of ['get', 'set'] as const) if (value[name]) made.put(name, value[name]);
  } else {
    if ('value' in next) made.put('value', value);
    tell('writable', WRITABLE);
  }
  tell('enumerable', ENUMERABLE);
  tell('configurable', CONFIGURABLE);
  return made;
}

/** The object behind, and a way to ask the handler, if it has something to say. `lie`: it said what cannot be. */
function open(pair: Pair, trap: string) {
  const { machine, target, handler } = pair;
  if (!target || !handler) return machine.fail('TypeError', `Cannot perform '${trap}' on a proxy that has been revoked`);
  const turn = handler.get(machine, trap);
  if (turn !== undefined && turn !== null && !isCallable(turn)) {
    machine.fail('TypeError', `${nameOf(turn)} returned for property '${trap}' of object '#<Object>' is not a function`);
  }
  return {
    machine,
    target,
    ask: isCallable(turn) ? (...args: Value[]) => machine.call(turn, handler, [target, ...args]) : null,
    lie: (what: string): never => machine.fail('TypeError', `'${trap}' on proxy: ${what}`),
  };
}

function lineBehind(pair: Pair): Obj | null {
  const { target, ask, lie } = open(pair, 'getPrototypeOf');
  if (!ask) return target.proto;
  const line = ask();
  if (line !== null && !(line instanceof Obj)) return lie('the answer is neither an object nor null');
  return target.isOpen || line === target.proto ? line : lie('the object behind takes no other line, and the answer is another');
}
function isOpenBehind(pair: Pair): boolean {
  const { target, ask, lie } = open(pair, 'isExtensible');
  if (!ask) return target.isOpen;
  const isOpen = Boolean(ask());
  return isOpen === target.isOpen ? isOpen : lie(`the answer is ${isOpen}, and for the object behind it is not`);
}
/** Makes an object ask in the two places where others only keep something. */
function veil(made: Obj, pair: Pair) {
  const obey = (isDone: boolean, trap: string) => {
    if (!isDone) pair.machine.fail('TypeError', `'${trap}' on proxy: the handler refused`);
  };
  // Nobody may think that it has found one of its properties before, so it shares its shape with no other object.
  made.shape = new Shape(true);
  made.inner = pair;
  Object.defineProperties(made, {
    proto: { get: () => lineBehind(pair), set: (line: Obj | null) => obey(made.follow(line), 'setPrototypeOf') },
    isOpen: { get: () => isOpenBehind(pair), set: () => obey(made.close(), 'preventExtensions') },
  });
}

/** Whether a value that was read or written contradicts a property that can never change. `way`: the function that it would go through. */
function contradicts(now: Property | null, value: Value, way: 'get' | 'set'): boolean {
  if (!isFixed(now)) return false;
  if (now.value instanceof Accessor) return !now.value[way] && (way === 'set' || value !== undefined);
  return !(now.flags & WRITABLE) && !Object.is(now.value, value);
}

class Proxied extends Obj {
  constructor(pair: Pair) {
    // Whoever asks whether it is a list means the object behind.
    super(null, pair.target!.kind === 'Array' ? 'Array' : 'Proxy');
    veil(this, pair);
  }
  override get isStrange() {
    return true;
  }

  follow(line: Obj | null): boolean {
    const { target, ask, lie } = open(this.inner as Pair, 'setPrototypeOf');
    if (!ask) return target.follow(line);
    if (!ask(line)) return false;
    return target.isOpen || line === target.proto || lie('the object behind takes no other line');
  }
  close(): boolean {
    const { target, ask, lie } = open(this.inner as Pair, 'preventExtensions');
    if (!ask) return target.close();
    if (!ask()) return false;
    return target.isOpen ? lie('the object behind is still open') : true;
  }

  override own(key: Key): Property | null {
    const pair = this.inner as Pair;
    const { machine, target, ask, lie } = open(pair, 'getOwnPropertyDescriptor');
    if (!ask) return target.own(key);
    const given = ask(shown(key));
    if (given !== undefined && !(given instanceof Obj)) return lie(`the answer for '${String(key)}' is neither an object nor undefined`);
    const now = target.own(key);
    if (!given) return now && (isFixed(now) || !target.isOpen) ? lie(`'${String(key)}' cannot be missing`) : null;
    const { isOpen } = target;
    // What was said of it is understood by giving it to an empty object, which then has all that was left open.
    const trial = new Obj(null);
    machine.call(pair.lay, undefined, [trial, 'it', given]);
    const next = trial.own('it')!;
    if (!wouldFit(now, { ...next, has: ALL }, isOpen)) lie(`'${String(key)}' cannot be as the answer says`);
    const isFinal = !(next.flags & (WRITABLE | ACCESSOR));
    if (isFixed(next) && (!isFixed(now) || (isFinal && now.flags & WRITABLE))) lie(`'${String(key)}' can still change`);
    return next;
  }
  override define(key: Key, next: Change): boolean {
    const { machine, target, ask, lie } = open(this.inner as Pair, 'defineProperty');
    if (!ask) return target.define(key, next);
    if (!ask(shown(key), told(machine, next))) return false;
    const now = target.own(key);
    const closes = next.has & ~(next.flags ?? 0);
    if (!wouldFit(now, next, target.isOpen)) lie(`'${String(key)}' cannot become this`);
    if (closes & CONFIGURABLE && !isFixed(now)) lie(`'${String(key)}' can still change`);
    if (isFixed(now) && now.flags & WRITABLE && closes & WRITABLE) lie(`'${String(key)}' can still be written`);
    return true;
  }
  override put(key: Key, value: Value | Accessor, flags = OPEN) {
    const { machine } = this.inner as Pair;
    if (!this.define(key, { value, flags, has: ALL })) machine.fail('TypeError', `'defineProperty' on proxy: the handler refused '${String(key)}'`);
  }
  override has(machine: Machine, key: Key): boolean {
    const { target, ask, lie } = open(this.inner as Pair, 'has');
    if (!ask) return target.has(machine, key);
    if (ask(shown(key))) return true;
    const now = target.own(key);
    return now && (isFixed(now) || !target.isOpen) ? lie(`'${String(key)}' cannot be missing`) : false;
  }
  override get(machine: Machine, key: Key, self: Value = this): Value {
    const { target, ask, lie } = open(this.inner as Pair, 'get');
    if (!ask) return target.get(machine, key, self);
    const value = ask(shown(key), self);
    return contradicts(target.own(key), value, 'get') ? lie(`'${String(key)}' always has another value`) : value;
  }
  override set(machine: Machine, key: Key, value: Value, self: Value = this): boolean {
    const { target, ask, lie } = open(this.inner as Pair, 'set');
    if (!ask) return target.set(machine, key, value, self);
    if (!ask(shown(key), value, self)) return false;
    return contradicts(target.own(key), value, 'set') ? lie(`'${String(key)}' cannot get another value`) : true;
  }
  override delete(key: Key): boolean {
    const { target, ask, lie } = open(this.inner as Pair, 'deleteProperty');
    if (!ask) return target.delete(key);
    if (!ask(shown(key))) return false;
    const now = target.own(key);
    return now && (isFixed(now) || !target.isOpen) ? lie(`'${String(key)}' cannot go away`) : true;
  }
  override keys(): Key[] {
    const { machine, target, ask, lie } = open(this.inner as Pair, 'ownKeys');
    if (!ask) return target.keys();
    const given = ask();
    if (!(given instanceof Obj)) return lie('the answer is not a list');
    const names = Array.from({ length: toLength(machine, given.get(machine, 'length')) }, (_, i) => {
      const name = given.get(machine, i);
      return typeof name === 'string' ? keyOf(name) : typeof name === 'symbol' ? name : lie(`${nameOf(name)} is not a valid property name`);
    });
    const said = new Set(names);
    if (said.size < names.length) lie('the answer has a name twice');
    const { isOpen } = target;
    const all = target.keys();
    // All are looked at before the first is missed.
    const missed = all.filter((key) => isFixed(target.own(key))).find((key) => !said.has(key));
    if (missed !== undefined) lie(`the answer does not have '${String(missed)}'`);
    if (!isOpen && (said.size !== all.length || !all.every((key) => said.has(key)))) lie('the object behind has other names, and takes no more');
    return names;
  }
}

/** One that can be called. To the machine it is a built-in function, and it answers all other questions as the one above does. */
class ProxiedFunction extends Native {
  constructor(pair: Pair) {
    super(null, (machine, self, args, made) => {
      const { target, ask, lie } = open(pair, made ? 'construct' : 'apply');
      if (!made) return ask ? ask(self, machine.list(args)) : machine.call(target, self, args);
      const given = ask ? ask(machine.list(args), made) : machine.construct(target, args, made);
      return given instanceof Obj ? given : lie('the answer is not an object');
    }, isConstructor(pair.target));
    veil(this, pair);
  }
}
/** Whether to ask it for anything is to ask the program. */
export const isProxy = (value: Value): boolean => value instanceof Proxied || value instanceof ProxiedFunction;
for (const [name, how] of Object.entries(Object.getOwnPropertyDescriptors(Proxied.prototype))) {
  if (name !== 'constructor') Object.defineProperty(ProxiedFunction.prototype, name, how);
}

export function addProxies(machine: Machine) {
  const lay = (machine.globals.get(machine, 'Object') as Obj).get(machine, 'defineProperty');
  const pairOf = ([target, handler]: Value[]): Pair => {
    if (!(target instanceof Obj) || !(handler instanceof Obj)) return machine.fail('TypeError', 'Cannot create proxy with a non-object as target or handler');
    return { machine, target, handler, lay };
  };
  const proxyOf = (pair: Pair) => (isCallable(pair.target) ? new ProxiedFunction(pair) : new Proxied(pair));
  // It has no `prototype`, because what it makes has whatever line the object behind has.
  const maker = machine.native('Proxy', 2, (_, __, args, made) =>
    (made ? proxyOf(pairOf(args)) : machine.fail('TypeError', "Constructor Proxy requires 'new'")), true);
  machine.equip(maker, { revocable: [2, (_, __, args) => {
    const pair = pairOf(args);
    const made = machine.object();
    const proxy = proxyOf(pair);
    made.put('proxy', proxy);
    made.put('revoke', machine.native('', 0, () => {
      pair.target = pair.handler = null;
      revoked.add(proxy);
      return undefined;
    }));
    return made;
  }] });
  machine.globals.put('Proxy', maker, HIDDEN);
}
