/**
 * # A value in a few words
 *
 * Beside a line of code there is room for some forty letters. So a list shows its first items and how many there are, an object its first
 * properties, and a long text its beginning.
 *
 * The program is never asked for anything. A property that is worked out by a function is only named, and so is a proxy, since to read it could change
 * what the program does next, and then whoever watches would see another program.
 */

import { Row } from '../machine/builtins/memory.ts';
import { isProxy } from '../machine/builtins/proxies.ts';
import { Accessor, Func, HOLE, isCallable, List, Obj, type Value } from '../machine/values.ts';

/** What lies this deep in a value is only hinted at, and something that has a name by then is only named. */
const DEEP = 2;
const NAME = /^[A-Za-z_$][\w$]*$/;

/** What a thing has under a name of its own, if it can be read without asking anybody. */
const quietly = (value: unknown, name: string) => (value instanceof Obj && !isProxy(value) ? value.own(name)?.value : undefined);
const className = (value: Obj): string => {
  const name = quietly(quietly(value.proto, 'constructor'), 'name');
  return typeof name === 'string' && name !== 'Object' ? name : '';
};

const quoted = (text: string, room: number) => JSON.stringify(text.length > room ? `${text.slice(0, Math.max(1, room - 1))}…` : text);

/** With so much room nothing has to be rounded. */
const AMPLE = 100;
/** A third is not meant to fill the line. But what is rounded has to say so. */
function numeral(value: number, room: number): string {
  if (Object.is(value, -0)) return '-0';
  const whole = String(value);
  return whole.length <= 12 || room >= AMPLE || Number.isInteger(value) ? whole : `≈${String(Number(value.toPrecision(7)))}`;
}

/** To write down a number of more digits than this takes longer than anybody would wait. */
const ENDLESS = 10n ** 20_000n;
/** About how large such a number is, from the first of its bits. */
function vast(value: bigint): string {
  const bits = (value < 0n ? -value : value).toString(16);
  const size = Math.log10(Number.parseInt(bits.slice(0, 13), 16)) + (bits.length - 13) * Math.log10(16);
  return `≈${value < 0n ? '-' : ''}${(10 ** (size % 1)).toFixed(2)}e+${Math.floor(size)}n`;
}
/** Of a long number the ends are shown, as they are what one compares, and how long it is. */
function whole(digits: string, room: number): string {
  const isLong = digits.length > room;
  return isLong ? `${digits.slice(0, 12)}…${digits.slice(-6)}n (${digits.replace('-', '').length} digits)` : `${digits}n`;
}

function simple(value: Exclude<Value, Obj>, room: number): string {
  if (typeof value === 'number') return numeral(value, room);
  if (typeof value === 'string') return quoted(value, room);
  if (typeof value === 'bigint') return value > ENDLESS || value < -ENDLESS ? vast(value) : whole(String(value), room);
  return String(value);
}

/** Whatever has parts writes them one by one, until the room is used up. */
function* partsOf(value: Obj, left: number, room: () => number): Generator<string> {
  const inside = (part: Value) => write(part, left - 1, room(), false);
  if (value instanceof List) {
    for (const item of value.items) yield item === HOLE ? '' : inside(item);
  } else if (value instanceof Row) {
    // One whose memory was given away has no length any more, and must not be asked for a way through it.
    for (let i = 0; i < value.items.length; i++) yield simple(value.items[i], room());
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

/** `left`: how many levels may still be opened. */
function write(value: Value, left: number, room: number, isOutermost: boolean): string {
  if (!(value instanceof Obj)) return simple(value, room);
  if (isProxy(value)) return 'Proxy';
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
    return `${className(value) || 'Error'}${typeof message === 'string' && message ? `: ${message.length > room ? `${message.slice(0, room - 1)}…` : message}` : ''}`;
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
  if (left <= 0 || (!isOutermost && kind && left < DEEP)) return title || `${open}…${close}`;

  let inner = '';
  const rest = () => Math.max(4, room - before.length - inner.length - 2);
  for (const part of partsOf(value, left, rest)) {
    // The first part is always there. The others have to fit, with a sign that there are more.
    if (inner && before.length + inner.length + part.length + 5 > room) return `${before}${open}${inner}, …${close}`;
    inner += `${inner && ', '}${part}`;
  }
  return !inner && kind && count < 0 ? kind : `${before}${open}${inner}${close}`;
}

/** `room`: about so many letters, and a few more if something cannot be said in less. `deep`: so many levels are opened. */
export const shown = (value: Value, room = 48, deep = DEEP) => write(value, deep, room, true);
