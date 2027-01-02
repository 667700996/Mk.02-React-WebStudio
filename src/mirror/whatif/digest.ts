/**
 * # Whether there is the same in it
 *
 * A list stays the same list when something else is put into it. And two lists are as good as one if there is the same in both. So to know whether two
 * runs hold the same at the same time, it does not do to ask which thing it is. What was in it is gone by the time anybody compares. What is kept is
 * one number, worked out from everything that can be reached in the thing. If two of these are different then so are the things. If they are equal,
 * the things may be taken to be so too, as the odds against it are one to two billion.
 *
 * Of something very large only so much is looked at, or to look at a long list again and again would take longer than to run the program. And where
 * nearly every value is large, as in a program that goes through a tree, most of them only get a short look. Whoever compares is told of that.
 */

import { Row, Store } from '../machine/builtins/memory.ts';
import { isProxy } from '../machine/builtins/proxies.ts';
import { pledgeOf } from '../machine/jobs.ts';
import { Accessor, type Cell, Func, HOLE, isCallable, List, Obj, type Value } from '../machine/values.ts';

/** So many parts are looked at in all, or so many in a short look. Of a thing with more than that, some are those at its end. */
const PARTS = 4096;
const FEW = 12;
const ENDS = 64;
/** If it comes to more than this for each value, and to more than that in all, the next ones get only a short look. */
const FAIR = 16;
const FREE = 4_000_000;
/** So many letters count as one part. */
const LETTERS = 8;

const floats = new Float64Array(1);
const halves = new Int32Array(floats.buffer);
const mix = (hash: number, part: number) => Math.imul(hash ^ part, 0x01000193) ^ (hash >>> 15);
function mixNumber(hash: number, value: number): number {
  floats[0] = value;
  return mix(mix(hash, halves[0]), halves[1]);
}

/** Looks into one thing after the other, and sees to it that this does not become too much work. */
export function createLooks() {
  let [count, spent] = [0, 0];
  let hash = 0;
  /** How many parts there is still time for. Below 0 if something was left out. */
  let left = 0;
  /** What was met and is to be looked into. What is met again is known by its place in here. */
  const met = new Map<Obj, number>();
  /** What was worked out for a prototype, so that it is done once and not for each thing that has it. */
  const lines = new Map<Obj, number>();

  /** Goes over all of them, or over as many as there is time for and the last ones. */
  function over(length: number, visit: (i: number) => void) {
    hash = mix(hash, length);
    const ends = length > left ? Math.min(ENDS, left >> 2) : 0;
    for (let i = 0; i < Math.min(length, left - ends); i++) visit(i);
    for (let i = length - ends; i < length; i++) visit(i);
    left -= length;
  }
  const meetText = (text: string) => {
    const [before, parts] = [left, Math.ceil(text.length / LETTERS)];
    left *= LETTERS;
    over(text.length, (i) => void (hash = mix(hash, text.charCodeAt(i))));
    left = before - parts;
  };
  function meet(value: Value | Accessor | typeof HOLE) {
    if (value instanceof Obj) {
      const number = met.get(value) ?? met.size;
      hash = mix(hash, number);
      met.set(value, number);
    } else if (value instanceof Accessor) [value.get, value.set].forEach(meet);
    else if (value === HOLE) hash = mix(hash, 3);
    else if (typeof value === 'number') hash = mixNumber(hash, value);
    else if (typeof value === 'bigint') {
      hash = mix(hash, 4);
      // To write a very long one takes very long, unless the digits are made of whole bits.
      if (BigInt.asIntN(53, value) === value) hash = mixNumber(hash, Number(value));
      else meetText(value.toString(16));
    } else {
      hash = mix(hash, typeof value === 'string' ? 1 : 2);
      // Each run makes its own symbols, so only their names are compared.
      meetText(String(value));
    }
  }
  /** Two functions are the same one if they are written in the same place. One of the machine itself has nothing but its name. */
  function meetPlace(turn: Obj) {
    if (turn instanceof Func) {
      hash = mix(hash, turn.code.span.at);
      meetText(turn.code.file.path);
    } else meet(turn.values[turn.shape.find('name')]);
  }
  /** What else a function knows would lead through half of the program. So of a thing it is only said that there is one. */
  const meetCell = ({ value }: Cell) => (typeof value === 'object' && value !== null ? void (hash = mix(hash, 5)) : meet(value));
  /** Which class it is of. What everything of that class can do is not looked at each time. */
  function meetLine(proto: Obj | null) {
    if (!proto) return void (hash = mix(hash, 6));
    let line = lines.get(proto);
    if (line === undefined) {
      // To ask a proxy would run a part of the program. This way nothing is found in one.
      const maker = proto.values[proto.shape.find('constructor')];
      if (!(maker instanceof Obj)) return meet(proto);
      const now = [hash, left];
      [hash, left] = [0, PARTS];
      meetPlace(maker);
      lines.set(proto, (line = hash));
      [hash, left] = now;
    }
    hash = mix(hash, line);
  }
  function lookInto(thing: Obj) {
    meetText(thing.kind);
    if (isProxy(thing)) return [(thing.inner as { target: Obj | null }).target, (thing.inner as { handler: Obj | null }).handler].forEach(meet);
    const { kind, inner } = thing;
    if (isCallable(thing)) {
      meetPlace(thing);
      if (thing instanceof Func) thing.cells.forEach(meetCell);
      else if (inner instanceof Obj) meet(inner);
      return;
    }
    meetLine(thing.proto);
    hash = mix(hash, Number(thing.isOpen));
    if (thing instanceof List || thing instanceof Row) over(thing.items.length, (i) => meet(thing.items[i]));
    else if (thing instanceof Store) {
      // One that was given away has nothing in it, and must not be looked into.
      const bytes = thing.bytes.byteLength ? new Uint8Array(thing.bytes) : [];
      over(bytes.length, (i) => meet(bytes[i]));
    } else if (inner instanceof Map) {
      hash = mix(hash, inner.size);
      for (const entry of inner as Map<Value, Value>) {
        if (left-- < 0) break;
        entry.forEach(meet);
      }
    } else if (kind === 'DataView') {
      const { store, view } = inner as { store: Store; view: DataView };
      meet(store);
      if (store.bytes.byteLength) [view.byteOffset, view.byteLength].forEach(meet);
    }
    else if (kind === 'RegExp') [(inner as RegExp).source, (inner as RegExp).flags].forEach(meet);
    else if (kind === 'Promise') [pledgeOf(thing)!.state, pledgeOf(thing)!.value].forEach(meet);
    else if (typeof inner !== 'object') meet(inner as Value);

    const { names, flags } = thing.shape;
    over(names.length, (i) => {
      meet(names[i]);
      hash = mix(hash, flags[i]);
      meet(thing.values[i]);
    });
    if (thing.secrets) for (const { value } of thing.secrets.values()) meet(value);
  }

  /**
   * One number for a value and everything in it. Nothing of the program is run for that. An odd one comes from a short look, and can only be held
   * against another of that kind.
   */
  function of(value: Value, isBrief = spent > FREE + FAIR * count): number {
    const time = isBrief ? FEW : PARTS;
    [hash, left] = [0x811c9dc5, time];
    met.clear();
    meet(value);
    for (const each of met.keys()) {
      if (left < 0) break;
      lookInto(each);
    }
    count += 1;
    spent += time - Math.max(left, 0);
    return (hash & ~1) | Number(isBrief);
  }
  return {
    of,
    /** Whether there is the same in it as in the one that got this number. */
    isLike: (value: Value, digest: number) => of(value, (digest & 1) === 1) === digest,
    /** Whether something was left out the last time. */
    get wasCut() {
      return left < 0;
    },
  };
}
