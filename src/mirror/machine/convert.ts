/**
 * # From one kind of value to another
 *
 * `'3' * 2` is 6 and `[] + {}` is a text, because every operation says what it wants and values are turned into that. Simple values are
 * turned by the machine below. An object is asked for a simple value first, and it may answer with functions of its own.
 */

import type { Machine } from './frame.ts';
import { isCallable, keyOf, Obj, type Key, type Value } from './values.ts';

type Simple = Exclude<Value, Obj>;

/** What an object is worth as a simple value. `hint`: what the one who asks would like. */
export function toSimple(machine: Machine, value: Value, hint: 'default' | 'number' | 'string' = 'default'): Simple {
  if (!(value instanceof Obj)) return value;
  const own = value.get(machine, Symbol.toPrimitive);
  if (own !== undefined && own !== null) {
    if (!isCallable(own)) machine.fail('TypeError', 'Symbol.toPrimitive is not a function');
    const given = machine.call(own, value, [hint]);
    if (!(given instanceof Obj)) return given;
    machine.fail('TypeError', 'Cannot convert object to primitive value');
  }
  for (const name of hint === 'string' ? ['toString', 'valueOf'] : ['valueOf', 'toString']) {
    const turn = value.get(machine, name);
    if (!isCallable(turn)) continue;
    const given = machine.call(turn, value, []);
    if (!(given instanceof Obj)) return given;
  }
  return machine.fail('TypeError', 'Cannot convert object to primitive value');
}

export function toText(machine: Machine, value: Value): string {
  if (typeof value === 'string') return value;
  const simple = toSimple(machine, value, 'string');
  if (typeof simple === 'symbol') machine.fail('TypeError', 'Cannot convert a Symbol value to a string');
  return String(simple);
}

export function toNumeric(machine: Machine, value: Value): number | bigint {
  if (typeof value === 'number') return value;
  const simple = toSimple(machine, value, 'number');
  if (typeof simple === 'symbol') machine.fail('TypeError', 'Cannot convert a Symbol value to a number');
  return typeof simple === 'bigint' ? simple : Number(simple);
}

export function toNumber(machine: Machine, value: Value): number {
  const numeric = toNumeric(machine, value);
  if (typeof numeric === 'bigint') machine.fail('TypeError', 'Cannot convert a BigInt value to a number');
  return numeric;
}

/** A whole number, for a place or a count. What is no number is 0. */
export function toWhole(machine: Machine, value: Value): number {
  const number = Math.trunc(toNumber(machine, value));
  return number || 0;
}

/** A length as lists have it: not below zero and not above what can be counted. */
export const toLength = (machine: Machine, value: Value) => Math.min(Math.max(toWhole(machine, value), 0), Number.MAX_SAFE_INTEGER);

/** A place that may be counted from the end, brought into a list of this length. */
export function toPlace(machine: Machine, value: Value, length: number, usual = 0): number {
  if (value === undefined) return usual;
  const place = toWhole(machine, value);
  return place < 0 ? Math.max(0, length + place) : Math.min(place, length);
}

export function toKey(machine: Machine, value: Value): Key {
  if (typeof value === 'number' || typeof value === 'string') return keyOf(value);
  const simple = toSimple(machine, value, 'string');
  return typeof simple === 'symbol' ? simple : keyOf(String(simple));
}

/** The object that stands for a simple value while somebody asks it for a property. */
export function toObject(machine: Machine, value: Value): Obj {
  if (value instanceof Obj) return value;
  if (value === undefined || value === null) return machine.fail('TypeError', 'Cannot convert undefined or null to object');
  return machine.wrap(value);
}

export function isLooselyEqual(machine: Machine, a: Value, b: Value): boolean {
  if (a instanceof Obj && b instanceof Obj) return a === b;
  if (a === null || a === undefined || b === null || b === undefined) return (a ?? null) === (b ?? null);
  const [left, right] = [toSimple(machine, a), toSimple(machine, b)];
  // Both are simple values now, and for those the rules below are the same.
  return left == right;
}

/** Equal as a Map and `includes` see it, where NaN is NaN. */
export const isSame = (a: Value, b: Value) => a === b || (a !== a && b !== b);

export const typeOf = (value: Value): string => (value === null ? 'object' : value instanceof Obj ? (isCallable(value) ? 'function' : 'object') : typeof value);

/** How a value is called in a message. */
export function nameOf(value: Value): string {
  if (typeof value === 'string') return JSON.stringify(value);
  if (!(value instanceof Obj)) return typeof value === 'symbol' ? value.toString() : String(value);
  return isCallable(value) ? 'function' : value.kind === 'Array' ? '[object Array]' : '#<Object>';
}
