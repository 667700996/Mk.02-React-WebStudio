/**
 * # A value in a few words
 *
 * Beside a line of code there is room for some forty letters. So a list shows its first items and how many there are, an object its first
 * properties, and a long text its beginning.
 *
 * The program is never asked for anything. A property that is worked out by a function is only named, since to read it could change what the
 * program does next, and then whoever watches would see another program.
 */

import { Row } from '../machine/builtins/memory.ts';
import { Accessor, Func, HOLE, isCallable, List, Obj, type Value } from '../machine/values.ts';

/** What lies this deep in a value is only hinted at, and something that has a name by then is only named. */
const DEEP = 2;
const NAME = /^[A-Za-z_$][\w$]*$/;

const className = (value: Obj): string => {
  const maker = value.proto?.own('constructor')?.value;
  const name = maker instanceof Obj ? maker.own('name')?.value : undefined;
  return typeof name === 'string' && name !== 'Object' ? name : '';
};

const quoted = (text: string, room: number) => JSON.stringify(text.length > room ? `${text.slice(0, Math.max(1, room - 1))}…` : text);

/** Seven digits are more than anyone compares by eye, and a third is not meant to fill the line. */
function numeral(value: number): string {
  if (Object.is(value, -0)) return '-0';
  const short = String(Number(value.toPrecision(7)));
  return Number.isInteger(value) || short.length >= String(value).length ? String(value) : short;
}

/** Of a long number the ends are shown, as they are what one compares, and how long it is. */
function whole(digits: string, room: number): string {
  const isLong = digits.length > room;
  return isLong ? `${digits.slice(0, 12)}…${digits.slice(-6)}n (${digits.replace('-', '').length} digits)` : `${digits}n`;
}

function simple(value: Exclude<Value, Obj>, room: number): string {
  if (typeof value === 'number') return numeral(value);
  if (typeof value === 'string') return quoted(value, room);
  if (typeof value === 'bigint') return whole(String(value), room);
  return String(value);
}

/** Whatever has parts writes them one by one, until the room is used up. */
function* partsOf(value: Obj, depth: number, room: () => number): Generator<string> {
  const inside = (part: Value) => write(part, depth + 1, room());
  if (value instanceof List) {
    for (const item of value.items) yield item === HOLE ? '' : inside(item);
  } else if (value instanceof Row) {
    for (const item of value.items) yield simple(item, room());
  } else if (value.kind === 'Map' || value.kind === 'Set') {
    for (const [key, held] of value.inner as Map<Value, Value>) yield value.kind === 'Set' ? inside(key) : `${inside(key)} → ${inside(held)}`;
  } else {
    const { names, flags } = value.shape;
    for (let i = 0; i < names.length; i++) {
      const held = value.values[i];
      const name = typeof names[i] === 'symbol' ? `[${String(names[i])}]` : NAME.test(String(names[i])) ? String(names[i]) : JSON.stringify(names[i]);
      if (flags[i] & 2) yield `${name}: ${held instanceof Accessor ? '…' : inside(held)}`;
    }
  }
}

function write(value: Value, depth: number, room: number): string {
  if (!(value instanceof Obj)) return simple(value, room);
  if (isCallable(value)) {
    const name = value.own('name')?.value;
    if (value instanceof Func && value.code.isClass) return `class ${String(name)}`.trimEnd();
    if (name || !(value instanceof Func)) return `${String(name) || 'function'}()`;
    // One without a name is best known by what it does.
    const { file, span } = value.code;
    const text = file.source.slice(span.at, span.end).replace(/\s+/g, ' ');
    return text.length > room ? `${text.slice(0, room - 1)}…` : text;
  }
  if (value.kind === 'Error') {
    const message = value.own('message')?.value;
    return `${className(value) || 'Error'}${typeof message === 'string' && message ? `: ${message.slice(0, room)}` : ''}`;
  }
  if (value.kind === 'RegExp') {
    const { source, flags } = value.inner as { source: string; flags: string };
    return `/${source}/${flags}`;
  }
  const isRow = value instanceof List || value instanceof Row;
  const count = isRow ? value.items.length : value.kind === 'Map' || value.kind === 'Set' ? (value.inner as Map<Value, Value>).size : -1;
  const kind = value.kind === 'Object' || value.kind === 'Array' ? className(value).replace(/^Array$/, '') : value.kind;
  const [open, close] = isRow ? '[]' : '{}';
  const title = [kind, count > 3 || (kind && count >= 0) ? `(${count})` : ''].join('');
  const before = title && `${title} `;
  if (depth >= DEEP || (depth && kind)) return title || `${open}…${close}`;

  let inner = '';
  const left = () => Math.max(4, room - before.length - inner.length - 2);
  for (const part of partsOf(value, depth, left)) {
    // The first part is always there. The others have to fit, with a sign that there are more.
    if (inner && before.length + inner.length + part.length + 5 > room) return `${before}${open}${inner}, …${close}`;
    inner += `${inner && ', '}${part}`;
  }
  return !inner && kind && count < 0 ? kind : `${before}${open}${inner}${close}`;
}

/** `room`: about so many letters, and a few more if something cannot be said in less. */
export const shown = (value: Value, room = 48) => write(value, 0, room);
