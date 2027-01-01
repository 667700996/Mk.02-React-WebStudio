/** JSON, read and written here, because both may ask functions of the program on the way. */

import { nameOf, toLength, toNumber, toText, toWhole } from '../convert.ts';
import type { Machine } from '../frame.ts';
import { CONFIGURABLE, ENUMERABLE, HIDDEN, isCallable, isList, keyOf, List, Obj, type Key, type Value } from '../values.ts';

const BLANK = /[ \t\n\r]*/y;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const LETTERS = /[^"\\\x00-\x1f]*/y;
const ESCAPED: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
const WORDS: Record<string, Value> = { true: true, false: false, null: null };

function read(machine: Machine, text: string): Value {
  let at = 0;
  const take = (pattern: RegExp): string => {
    pattern.lastIndex = at;
    const found = pattern.exec(text)?.[0] ?? '';
    at += found.length;
    return found;
  };
  const refuse = (): never => machine.fail('SyntaxError', at >= text.length ? 'Unexpected end of JSON input' : `Unexpected token '${text[at]}' at position ${at} of JSON`);
  const expect = (sign: string) => {
    if (text[at] !== sign) refuse();
    at++;
  };

  function quoted(): string {
    expect('"');
    let all = '';
    for (;;) {
      all += take(LETTERS);
      if (text[at] === '"') {
        at++;
        return all;
      }
      expect('\\');
      const sign = text[at];
      if (sign === 'u') {
        const code = text.slice(at + 1, at + 5);
        if (!/^[\da-fA-F]{4}$/.test(code)) refuse();
        all += String.fromCharCode(parseInt(code, 16));
        at += 5;
      } else if (Object.hasOwn(ESCAPED, sign)) {
        all += ESCAPED[sign];
        at++;
      } else refuse();
    }
  }
  /** What stands between two brackets, with commas. */
  function parts(close: string, part: () => void) {
    at++;
    take(BLANK);
    while (text[at] !== close) {
      part();
      take(BLANK);
      if (text[at] === close) break;
      expect(',');
      take(BLANK);
      if (text[at] === close) refuse();
    }
    at++;
  }
  function value(): Value {
    take(BLANK);
    const sign = text[at];
    if (sign === '"') return quoted();
    if (sign === '[') {
      const items: Value[] = [];
      parts(']', () => items.push(value()));
      return machine.list(items);
    }
    if (sign === '{') {
      const made = machine.object();
      parts('}', () => {
        const key = keyOf(quoted());
        take(BLANK);
        expect(':');
        made.put(key, value());
      });
      return made;
    }
    for (const word in WORDS) {
      if (!text.startsWith(word, at)) continue;
      at += word.length;
      return WORDS[word];
    }
    const number = take(NUMBER);
    return number ? Number(number) : refuse();
  }

  const all = value();
  take(BLANK);
  return at < text.length ? refuse() : all;
}

/** What is kept as a number is a text for the program. */
const shown = (key: Key): Value => (typeof key === 'number' ? String(key) : key);
const visible = (from: Obj) => from.keys().filter((key) => typeof key !== 'symbol' && (from.own(key)?.flags ?? 0) & ENUMERABLE);

/** Goes through what was read from the inside to the outside, and lets the program change it. */
function revive(machine: Machine, holder: Obj, key: Key, turn: Value): Value {
  const value = holder.get(machine, key);
  if (value instanceof Obj) {
    for (const each of isList(value) ? Array(toLength(machine, value.get(machine, 'length'))).keys() : visible(value)) {
      const next = revive(machine, value, each, turn);
      if (next === undefined) value.delete(each);
      else value.define(each, { value: next, flags: 7, has: 7 });
    }
  }
  return machine.call(turn, holder, [shown(key), value]);
}

function write(machine: Machine, value: Value, change: Value, space: Value): Value {
  const isSimple = (each: Value, kinds: string[]) => kinds.includes(typeof each) || (each instanceof Obj && kinds.includes(each.kind));
  const turn = isCallable(change) ? change : null;
  const chosen = change instanceof List
    ? [...new Set(change.items.flatMap((each) => (isSimple(each, ['string', 'number']) ? [keyOf(toText(machine, each))] : [])))] : null;
  const step = isSimple(space, ['number']) ? ' '.repeat(Math.min(10, Math.max(0, toWhole(machine, space))))
    : isSimple(space, ['string']) ? toText(machine, space).slice(0, 10) : '';
  const around: Obj[] = [];

  /** The text of what a holder has under a key, or undefined where nothing is to be written. */
  function textOf(holder: Obj, key: Key, margin: string): string | undefined {
    let now = holder.get(machine, key);
    if (now instanceof Obj || typeof now === 'bigint') {
      const own = machine.objectOf(now).get(machine, 'toJSON');
      if (isCallable(own)) now = machine.call(own, now, [shown(key)]);
    }
    if (turn) now = machine.call(turn, holder, [shown(key), now]);
    if (now instanceof Obj) {
      if (now.kind === 'number') now = toNumber(machine, now);
      else if (now.kind === 'string') now = toText(machine, now);
      else if (now.kind === 'boolean' || now.kind === 'bigint') now = now.inner as Value;
    }
    if (typeof now === 'bigint') return machine.fail('TypeError', 'Do not know how to serialize a BigInt');
    if (typeof now === 'number') return Number.isFinite(now) ? String(now) : 'null';
    if (typeof now === 'string') return JSON.stringify(now);
    if (now === null || typeof now === 'boolean') return String(now);
    if (!(now instanceof Obj) || isCallable(now)) return undefined;
    if (around.includes(now)) return machine.fail('TypeError', `Converting circular structure to JSON: ${nameOf(now)} is inside itself`);
    around.push(now);
    const text = isList(now) ? enclose(itemsOf(now, margin + step), '[]', margin) : enclose(partsOf(now, margin + step), '{}', margin);
    around.pop();
    return text;
  }
  const itemsOf = (list: Obj, margin: string) => Array.from({ length: toLength(machine, list.get(machine, 'length')) }, (_, i) => textOf(list, i, margin) ?? 'null');
  const partsOf = (from: Obj, margin: string) => (chosen ?? visible(from)).flatMap((key) => {
    const text = textOf(from, key, margin);
    return text === undefined ? [] : [`${JSON.stringify(String(key))}:${step && ' '}${text}`];
  });
  const enclose = (texts: string[], [open, close]: string, margin: string) =>
    (!texts.length ? open + close : step ? `${open}\n${margin}${step}${texts.join(`,\n${margin}${step}`)}\n${margin}${close}` : open + texts.join(',') + close);

  const holder = machine.object();
  holder.put('', value);
  return textOf(holder, '', '');
}

export function addJson(machine: Machine) {
  const json = machine.object();
  machine.equip(json, {
    parse: [2, (_, __, [text, turn]) => {
      const value = read(machine, toText(machine, text));
      if (!isCallable(turn)) return value;
      const holder = machine.object();
      holder.put('', value);
      return revive(machine, holder, '', turn);
    }],
    stringify: [3, (_, __, [value, change, space]) => write(machine, value, change, space)],
  });
  json.put(Symbol.toStringTag, 'JSON', CONFIGURABLE);
  machine.globals.put('JSON', json, HIDDEN);
}
