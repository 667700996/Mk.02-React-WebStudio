/**
 * # What built-in functions do to what they are given
 *
 * A built-in function is a closed box: what it says may depend on everything that it was given and on all that is in there. For most of
 * them that is good enough. But the program would soon be lost in its own lists if `pop` were said to depend on the whole list. So for
 * those that only move things about, the same is done to the events behind these things, often by the very same method of the machine below.
 *
 * And some change what they are given. Whoever reads from it later has to be led to them, so every one of these has to stand here. A test
 * calls all built-in functions and looks at what has changed.
 */

import type { Machine } from '../machine/frame.ts';
import { Row, Store } from '../machine/builtins/memory.ts';
import { Accessor, ENUMERABLE, isCallable, List, Obj, type Value } from '../machine/values.ts';
import { handsOver, type Done, type Effect } from './ledger.ts';
import { eachWriter, idsOf, markNew, markOf, ownOf, partOf, rowOf, simpleKey, writeAll, writePlace, writeRow, writersIn, type Gives } from './marks.ts';
import { KIND } from './trail.ts';

const isPlain = (value: Value): value is List => value instanceof List && !value.shape.names.length;
/** Places may be given in many ways. Only for the plain one it is known here what they mean. */
const isPlace = (value: Value) => value === undefined || typeof value === 'number';
/** What wrote a place, if that was one event. Less than 0 if more was made then. */
function only(object: Obj, key: Parameters<typeof eachWriter>[1]): number {
  let found = 0;
  eachWriter(object, key, (id, isPart) => (found = isPart ? -id : id));
  return found;
}

const changes: Effect = { after: ({ tracer, self, id }) => void (self instanceof Obj && writeAll(tracer.trail, self, id)) };
const changesFirst: Effect = { after: ({ tracer, asked: { values: [first] }, id }) => void (first instanceof Obj && writeAll(tracer.trail, first, id)) };
const closes: Effect = { isLight: true, after({ asked: { values: [first], ids }, id }) {
  if (!(first instanceof Obj)) return;
  const mark = markOf(first);
  mark.closed = id;
  mark.whole = 0;
  // It gives out what it was given.
  return ids[0];
} };
/** The second argument is a name, and something is done under it. `given`: what is there afterwards, if the third argument says so. */
const changesPlace = (given: (done: Done) => number = () => 0): Effect => ({ places: [1], after(done) {
  const { tracer, asked: { values: [target, key] }, id, kept } = done;
  if (!(target instanceof Obj)) return;
  const name = simpleKey(key);
  if (name === null) return tracer.spoil(target, id);
  const only = given(done);
  writePlace(target, name, only ? kept(only) : partOf(tracer.trail, id));
} });
const describes = changesPlace(({ asked: { values: [, , given] } }) => (given instanceof Obj && given.own('value') ? only(given, 'value') : 0));

/** What wrote the value that was found under each name. A getter has said it just now. */
function foundIn({ tracer, came }: Done, source: Obj): (key: Parameters<typeof only>[1], value: Value) => number {
  const answerTo = tracer.answersSince(tracer.came.length - came.length);
  return (key, value) => (source.own(key)?.value instanceof Accessor ? answerTo(value) : only(source, key));
}

/** Gives out a list of what stands in an object, each with its name or without. */
const lists = (gives: Gives): Effect => ({ after(done) {
  const { tracer, asked: { values: [source] }, result, id } = done;
  if (!(source instanceof Obj) || !(result instanceof List)) return;
  markNew(result, id);
  const names = source.keys().filter((key) => typeof key !== 'symbol' && ((source.own(key)?.flags ?? 0) & ENUMERABLE));
  // A getter may have changed the object on the way.
  if (gives === 'keys' || names.length !== result.items.length) return;
  const found = foundIn(done, source);
  const ids = names.map((name, i) => ownOf(tracer.trail, found(name, gives === 'values' ? result.items[i] : (result.items[i] as List).items[1]) || -id));
  if (gives === 'values') markOf(result).row = ids;
  else result.items.forEach((pair, i) => {
    markNew(pair as List, id);
    markOf(pair as List).row = [partOf(tracer.trail, id), ids[i]];
  });
} });

/** Does to the row of events what the method does to the list. Anything unusual may have changed all of it. */
const moves = (move: (row: number[], done: Done) => number | void, places?: readonly number[], more: Effect = {}): Effect => ({ isLight: true, places, ...more, after(done) {
  const { tracer, self, id, length, asked: { values, ids } } = done;
  if (!(self instanceof Obj)) return;
  if (!isPlain(self) || values.some((value, i) => places?.includes(i) && !isPlace(value))) return tracer.spoil(self, id, ids);
  const row = rowOf(self, length);
  row.length = length;
  const found = move(row, done);
  const mark = markOf(self);
  mark.whole = 0;
  if (self.items.length !== length) mark.size = id;
  // Of what comes at the end or leaves from there, nothing else is moved.
  if (places) mark.moved = id;
  if (found) tracer.trail.turn(id, KIND.changed);
  return found;
} });
/** The events of what comes into the list. */
const brought = ({ asked: { ids }, kept }: Done, from = 0) => ids.slice(from).map(kept);
/** The thing that leaves the list, or its base if nothing else is known. */
const leaves = (id: number | undefined, { self }: Done) => id || -markOf(self as Obj).base;

/** Gives the new list the events of what it was made of. */
const fills = (ids: (done: Done) => readonly number[] | null, isLight = false): Effect => ({ isLight, after(done) {
  const { result, id } = done;
  if (!(result instanceof List)) return;
  markNew(result, id);
  const found = ids(done);
  if (found?.length === result.items.length) markOf(result).row = [...found];
} });
const isTrue = (value: Value) => (value instanceof Obj ? true : Boolean(value));
/** Gives out a thing of the list because of what the function said about it and all those before. What function it is shows in that. */
const finds = (isFromEnd: boolean): Effect => ({ isLight: true, isCounting: true, isBlind: true, after({ tracer, self, result, length, came, id }) {
  if (!(self instanceof Obj)) return;
  const at = isFromEnd ? length - came.length : came.length - 1;
  const isFound = came.length > 0 && isTrue(tracer.results(tracer.came.length - 1)[0]);
  const isKnown = isPlain(self) && Object.is(self.items[at], result);
  const whole = isFound && !isKnown ? tracer.whole({ here: 0, control: 0 }, self) : 0;
  const all = tracer.trail.add(KIND.gathered, tracer.trail.placeOf(id), 0);
  for (const each of [whole, ...came]) tracer.trail.link(each);
  return isFound && isKnown ? tracer.keep(id, only(self, at), all) : -all;
} });
const listed = ({ tracer }: Done, value: Value): readonly number[] | null => (isPlain(value) ? idsOf(tracer.trail, value) : null);

const LISTS: Record<string, Effect> = {
  push: moves((row, done) => void row.push(...brought(done)), undefined, { isCounting: true, isBlind: true }),
  unshift: moves((row, done) => void row.unshift(...brought(done)), [], { isCounting: true, isBlind: true }),
  pop: moves((row, done) => (done.length ? leaves(row.pop(), done) : 0), undefined, { isCounting: true }),
  shift: moves((row, done) => (done.length ? leaves(row.shift(), done) : 0), [], { isCounting: true }),
  reverse: moves((row) => void row.reverse(), []),
  fill: moves((row, { kept, asked: { values, ids } }) => void row.fill(kept(ids[0]), values[1] as number, values[2] as number), [1, 2]),
  copyWithin: moves((row, { asked: { values } }) => void row.copyWithin(values[0] as number, values[1] as number, values[2] as number), [0, 1, 2]),
  splice: moves((row, done) => {
    const { asked: { values }, result, id, self, tracer } = done;
    if (!(result instanceof List)) return tracer.spoil(self as Obj, id);
    const { base } = markOf(self as Obj);
    const gone = row.splice(values[0] as number, result.items.length, ...brought(done, 2));
    markNew(result, id);
    markOf(result).row = gone.map((each) => each || partOf(tracer.trail, base));
  }, [0, 1], { isCounting: true }),
  sort: changes,
  slice: { places: [0, 1], ...fills((done) => {
    const { self, asked: { values } } = done;
    return values.every(isPlace) ? (listed(done, self)?.slice(values[0] as number, values[1] as number) ?? null) : null;
  }, true) },
  concat: fills((done) => {
    const { self, asked: { values, ids } } = done;
    const parts = [self, ...values].map((each, i) => (each instanceof List ? listed(done, each) : [i ? ids[i - 1] : 0]));
    return parts.every((part) => part !== null) ? parts.flat() : null;
  }),
  toReversed: fills((done) => listed(done, done.self)?.slice().reverse() ?? null),
  // It was asked before which kind of list it should be.
  map: fills(({ tracer, came, result }) => {
    const { items } = result as List;
    const said = tracer.results(tracer.came.length - items.length);
    return items.every((item, i) => Object.is(item, said[i])) ? came.slice(-items.length) : null;
  }),
  filter: fills((done) => {
    const ids = listed(done, done.self);
    const { tracer, came, length, id } = done;
    // Each of them is there because of what the function said about it.
    const said = tracer.results(tracer.came.length - length);
    return ids && came.length >= length && length ? ids.flatMap((each, i) => (isTrue(said[i]) ? [tracer.keep(id, each, came[came.length - length + i])] : [])) : null;
  }),
  with: fills((done) => {
    const { self, asked: { values: [at], ids } } = done;
    const row = typeof at === 'number' ? listed(done, self)?.slice() : null;
    if (row) row[Math.trunc((at as number) < 0 ? row.length + (at as number) : (at as number))] = ids[1];
    return row ?? null;
  }),
  toSpliced: fills((done) => {
    const { self, asked: { values, ids } } = done;
    const row = values.slice(0, 2).every(isPlace) ? listed(done, self)?.slice() : null;
    if (row && values.length > 1) row.splice(values[0] as number, values[1] as number, ...ids.slice(2));
    else row?.splice(values[0] as number);
    return row ?? null;
  }),
  find: finds(false),
  findLast: finds(true),
  at: { isLight: true, places: [0], after({ self, asked: { values: [at] }, length }) {
    if (!isPlain(self) || typeof at !== 'number' || !Number.isInteger(at)) return changesNothing(self);
    return only(self, at < 0 ? Math.max(0, length + at) : at);
  } },
  flat: { isDeep: true },
};
/** For those that were said to look at little, and then had to look at something unusual. */
const changesNothing = (self: Value) => (self instanceof Obj ? -markOf(self).base : 0);

const entriesOf = (object: Obj) => (markOf(object).entries ??= new Map());
/** A Map makes 0 of -0. */
function nameFrom(tracer: Done['tracer'], id: number, key: Value, keyId: number): number {
  const name = tracer.keep(id, keyId);
  if (Object.is(key, -0)) tracer.trail.turn(name, KIND.fitted);
  return name;
}
const namesOf = (object: Obj) => (markOf(object).names ??= new Map());
const entry = (self: Value, key: Value) => (self instanceof Obj ? (entriesOf(self).get(key) ?? -markOf(self).base) : 0);
function enter({ tracer, self, asked: { values: [key], ids: [keyId, valueId] }, id }: Done) {
  if (!(self instanceof Obj)) return;
  entriesOf(self).set(key === 0 ? 0 : key, valueId === undefined ? nameFrom(tracer, id, key, keyId) : tracer.keep(id, valueId, keyId));
  const mark = markOf(self);
  mark.size = id;
  mark.whole = 0;
  if (valueId === undefined) return;
  // It keeps the first name that it was given.
  const name = nameFrom(tracer, id, key, keyId);
  if (!namesOf(self).has(key)) namesOf(self).set(key === 0 ? 0 : key, name);
}
/** Made from a list of pairs, or of things. Each of them is known by what was in the list, and by nothing else of it. */
const filled = (isPaired: boolean): Effect => ({ isDeep: true, after({ tracer, asked: { values: [source] }, result, id }) {
  if (!(result instanceof Obj) || !(source instanceof Obj) || !isPlain(source)) return;
  markNew(result, id);
  const rows = isPaired ? source.items.map((each) => (each instanceof List && isPlain(each) ? { key: each.items[0], ids: idsOf(tracer.trail, each) } : null)) : idsOf(tracer.trail, source).map((valueId, i) => ({ key: source.items[i], ids: [0, valueId] }));
  if (!rows.every((row) => row !== null)) return;
  for (const { key, ids: [keyId = 0, valueId = 0] } of rows) {
    const put = tracer.keep(id, valueId, keyId);
    const name = simpleKey(key as Value);
    if (result.inner instanceof Map) {
      entriesOf(result).set(key as Value, put);
      if (isPaired) namesOf(result).set(key as Value, nameFrom(tracer, id, key as Value, keyId || -id));
    }
    else if (name === null) writeAll(tracer.trail, result, id);
    else writePlace(result, name, put);
  }
} });
/** What an entry has its name from. Once it is gone, that is what took it away. */
const named = (self: Value, key: Value) => (self instanceof Obj && markOf(self).names?.get(key)) || entry(self, key);
const KEPT: Record<string, Effect> = {
  get: { isLight: true, places: [0], after: ({ self, asked: { values: [key] } }) => entry(self, key) },
  // That it is there is not what it is.
  has: { isLight: true, places: [0], after: ({ self, asked: { values: [key] } }) => -Math.abs(named(self, key)) },
  set: { isLight: true, isCounting: true, places: [0], puts: [1], after: enter },
  add: { isLight: true, isCounting: true, after: enter },
  delete: { isLight: true, isCounting: true, places: [0], after(done) {
    enter(done);
    const { tracer: { trail }, self, asked: { values: [key], ids: [keyId] }, id } = done;
    if (!(self instanceof Obj)) return;
    // That nothing is there any more is neither its name nor what else is in there.
    markOf(self).names?.delete(key);
    entriesOf(self).set(key === 0 ? 0 : key, trail.add(KIND.changed, trail.placeOf(id), trail.underOf(id)));
    trail.link(keyId);
  } },
  clear: changes,
};

/** The numbers of a list go into memory one by one, so each keeps its own event. One may have become another there to fit in. */
function pour({ tracer, id }: Done, row: Row, values: readonly Value[], ids: readonly number[], begin = 0) {
  values.forEach((value, i) => {
    const isSame = Object.is(value, row.items[begin + i]);
    // There is one for each, whatever it is, for the same run has to have the same events with other numbers.
    const put = tracer.keep(id, ids[i] || -id);
    if (!isSame) tracer.trail.turn(put, KIND.fitted);
    writeRow(row, begin + i, begin + i + 1, put);
  });
}
const numbersIn = (source: List | Row): [Value[], number[]] => [Array.from<Value>(source.items), Array.from(source.items, (_, i) => only(source, i))];
const pours: Effect = { after(done) {
  const { tracer, asked: { values: [source, turn] }, result, id, came } = done;
  if (!(result instanceof Row) || !(source instanceof Obj) || source instanceof Store) return;
  markNew(result, id);
  const count = result.items.length;
  // Other things may have been asked before, but at last the function says one number after the other.
  if (isCallable(turn) && count) pour(done, result, tracer.results(tracer.came.length - count), came.slice(-count));
  else if (!isCallable(turn) && (isPlain(source) || source instanceof Row)) pour(done, result, ...numbersIn(source));
} };
/** How much there is does not depend on what it is. */
const measures: Effect = { isLight: true, after: ({ self }) => (self instanceof Obj ? -Math.max(markOf(self).base, self instanceof Row ? markOf(self.store).base : 0) : 0) };

const ROWS: Record<string, Effect> = {
  set: { places: [1], after(done) {
    const { tracer, self, asked: { values: [from, at] }, id } = done;
    if (!(self instanceof Row)) return;
    const begin = typeof at === 'number' ? at : 0;
    if (isPlain(from) || from instanceof Row) pour(done, self, ...numbersIn(from), begin);
    else writeRow(self, begin, self.items.length, partOf(tracer.trail, id));
  } },
  fill: { isLight: true, places: [1, 2], after({ tracer, self, asked: { values: [, from, to] }, id }) {
    if (!(self instanceof Row)) return;
    const { length } = self.items;
    const place = (value: Value, usual: number) => (value === undefined ? usual : typeof value !== 'number' ? null : value < 0 ? Math.max(0, length + value) : Math.min(length, value));
    const [begin, end] = [place(from, 0), place(to, length)];
    if (begin === null || end === null) tracer.spoil(self, id);
    else if (end > begin) writeRow(self, Math.trunc(begin), Math.trunc(end), partOf(tracer.trail, id));
  } },
  sort: changes, reverse: changes, copyWithin: changes,
  at: { isLight: true, places: [0], after: ({ self, asked: { values: [at] } }) => (self instanceof Row && typeof at === 'number' ? only(self, at < 0 ? self.items.length + at : at) : changesNothing(self)) },
  // It shows the same memory and looks at none of it.
  subarray: { isLight: true },
};

/** The next thing that one of the iterators gives out that come with lists and maps. */
const steps: Effect = { isLight: true, after({ tracer, self, result, id }) {
  if (!(self instanceof Obj) || !(result instanceof Obj)) return;
  const mark = markOf(self);
  const at = mark.size++;
  mark.moved = id;
  const given = result.own('value')?.value as Value;
  const own = (found: number) => ownOf(tracer.trail, found) || id;
  const { behind, gives } = mark;
  const paced = mark.pace?.next().value;
  let found = id;
  if (behind && given !== undefined) {
    const isList = !(behind.inner instanceof Map);
    const isPair = gives === 'entries' && given instanceof List;
    const key = mark.pace ? paced : isPair ? given.items[0] : given;
    const inIt = isList ? only(behind, at) : entry(behind, key);
    // The name of an entry is not what the entry came to. In a Set the two are the same.
    const name = isList ? partOf(tracer.trail, id) : own(named(behind, key));
    found = gives === 'keys' ? name : isPair ? id : own(inIt);
    if (isPair) {
      markNew(given, id);
      markOf(given).row = [name, own(inIt)];
    }
  }
  tracer.found = found;
  markNew(result, id);
  writePlace(result, 'value', found);
} };
const walks = (gives: Gives): Effect => ({ isLight: true, after({ self, result, id }) {
  if (!(self instanceof Obj) || !(result instanceof Obj)) return;
  markNew(result, id);
  Object.assign(markOf(result), { behind: self, gives, pace: gives === 'values' && self.inner instanceof Map ? self.inner.keys() : null });
} });
const WALKS = { keys: walks('keys'), values: walks('values'), entries: walks('entries') };

/** Every built-in function of which something is to be said. */
export function libraryOf(machine: Machine): Map<Obj, Effect> {
  const { realm, globals } = machine;
  const library = new Map<Obj, Effect>();
  const say = (on: Obj | null | undefined, effects: Record<string, Effect>) => {
    for (const [name, effect] of Object.entries(effects)) {
      const turn = on?.own(name)?.value;
      if (turn instanceof Obj) library.set(turn, effect);
    }
  };
  const inside = (name: string) => globals.own(name)?.value as Obj | undefined;
  const behind = (name: string) => inside(name)?.own('prototype')?.value as Obj | undefined;
  const asks = (on: Obj | null | undefined, name: string, effect: Effect) => {
    const pair = on?.own(name)?.value;
    if (pair instanceof Accessor && pair.get instanceof Obj) library.set(pair.get, effect);
  };

  say(realm.list, { ...LISTS, ...WALKS });
  for (const name of ['Map', 'Set', 'WeakMap', 'WeakSet']) {
    say(behind(name), { ...KEPT, ...WALKS });
    asks(behind(name), 'size', { isLight: true, after: ({ self }) => (self instanceof Obj ? -(markOf(self).size || markOf(self).base) : 0) });
  }
  const rows = behind('Int8Array')?.proto;
  say(rows, { ...ROWS, ...WALKS });
  for (const on of [rows, behind('ArrayBuffer'), behind('DataView')]) for (const name of ['length', 'byteLength', 'byteOffset']) asks(on, name, measures);
  const row = inside('Int8Array')?.proto;
  say(row, { from: pours });
  for (const name of Object.getOwnPropertyNames(globalThis)) if (/^(Big)?(Int|Uint|Float)\d+(Clamped)?Array$/.test(name) && inside(name)) library.set(inside(name)!, pours);
  say(realm.listIterator, { next: steps });
  const itself = realm.iterator.own(Symbol.iterator)?.value;
  if (itself instanceof Obj) library.set(itself, { isLight: true });
  for (const name of ['Map', 'Set']) {
    const walk = behind(name)?.own('entries')?.value as Obj | undefined;
    // Nobody can reach the object behind these iterators but through one of them.
    const line = walk && (machine.call(walk, machine.construct(inside(name)!, []), []) as Obj).proto;
    say(line, { next: steps });
  }
  // A generator keeps track of itself, and what it gives out came back from its frame.
  const wakes: Effect = { isLight: true, after({ tracer, result, came, id }) {
    const last = came.at(-1);
    if (last) tracer.found = last;
    if (!(result instanceof Obj)) return;
    markNew(result, id);
    if (last) writePlace(result, 'value', last);
  } };
  say(realm.generator, { next: wakes, return: wakes, throw: wakes });

  say(realm.function, { call: handsOver, apply: handsOver, bind: { isLight: true, after({ result, asked: { ids }, id }) {
    if (!(result instanceof Obj)) return;
    markNew(result, id);
    markOf(result).row = ids.slice(1);
  } } });
  say(inside('Object'), {
    assign: { after(done) {
      const { asked: { values: [target, ...sources], ids }, kept } = done;
      if (!(target instanceof Obj)) return;
      sources.forEach((source, i) => {
        // The letters of a text are its places.
        if (typeof source === 'string') [...source].forEach((_, at) => writePlace(target, at, kept(-ids[i + 1])));
        if (!(source instanceof Obj)) return;
        const found = foundIn(done, source);
        for (const key of source.keys()) if ((source.own(key)?.flags ?? 0) & ENUMERABLE) writePlace(target, key, kept(found(key, target.own(key)?.value as Value) || -ids[i + 1]));
      });
    } },
    keys: lists('keys'), values: lists('values'), entries: lists('entries'),
    defineProperty: describes, defineProperties: { ...changesFirst, isDeep: true }, create: { isDeep: true }, setPrototypeOf: changesFirst, freeze: closes, seal: closes, preventExtensions: closes, fromEntries: filled(true),
  });
  say(inside('Reflect'), { apply: handsOver, construct: handsOver, defineProperty: describes, set: changesPlace(({ asked: { ids } }) => ids[2]), deleteProperty: changesPlace(), setPrototypeOf: changesFirst, preventExtensions: { ...closes, after: (done) => void closes.after!(done) } });
  say(inside('Atomics'), Object.fromEntries(['add', 'and', 'exchange', 'compareExchange', 'or', 'store', 'sub', 'xor'].map((name) => [name, changesFirst])));
  say(inside('Array'), { from: { ...fills((done) => (done.asked.values[1] === undefined ? listed(done, done.asked.values[0]) : done.came)), isDeep: true }, of: fills(({ asked }) => asked.ids) });
  say(inside('JSON'), { stringify: { isDeep: true }, parse: {} });
  for (const name of ['Map', 'Set', 'WeakMap', 'WeakSet']) if (inside(name)) library.set(inside(name)!, filled(name.endsWith('Map')));
  if (inside('structuredClone')) library.set(inside('structuredClone')!, { isDeep: true });
  say(inside('Promise'), { all: { isDeep: true }, allSettled: { isDeep: true }, any: { isDeep: true }, race: { isDeep: true } });
  const view = behind('DataView');
  for (const name of view?.shape.names ?? []) if (typeof name === 'string' && name.startsWith('get')) {
    const size = Number(/\d+/.exec(name)![0]) / 8;
    say(view, { [name]: { isLight: true, places: [0], after({ tracer, self, asked: { values: [at] }, id }) {
      if (!(self instanceof Obj)) return;
      const begin = isPlace(at) ? Math.trunc(Number(at ?? 0)) : null;
      const writers: number[] = [];
      if (begin === null) writers.push(tracer.whole({ here: 0, control: 0 }, self));
      else writersIn(self, begin, begin + size, (each, isPart) => writers.push(isPart ? partOf(tracer.trail, each) : each));
      if (writers.length < 2) return -(writers[0] ?? 0);
      const all = tracer.trail.add(KIND.gathered, tracer.trail.placeOf(id), 0);
      for (const each of writers) tracer.trail.link(each);
      return -all;
    } } });
  }
  for (const name of view?.shape.names ?? []) if (typeof name === 'string' && name.startsWith('set')) {
    const size = Number(/\d+/.exec(name)![0]) / 8;
    say(view, { [name]: { isLight: true, places: [0], after({ tracer, self, asked: { values: [at], ids: [atId, valueId] }, id }) {
      if (!(self instanceof Obj)) return;
      if (isPlace(at)) writeRow(self, Math.trunc(Number(at ?? 0)), Math.trunc(Number(at ?? 0)) + size, tracer.keep(id, valueId || -id, atId));
      else tracer.spoil(self, id);
    } } });
  }
  const date = behind('Date');
  for (const name of date?.shape.names ?? []) if (typeof name === 'string' && name.startsWith('set')) say(date, { [name]: changes });
  // A pattern keeps in mind where it is.
  const pattern = behind('RegExp');
  say(pattern, { exec: changes, test: changes, compile: changes });
  for (const name of pattern?.shape.names ?? []) if (typeof name === 'symbol') {
    const turn = pattern!.own(name)?.value;
    if (turn instanceof Obj) library.set(turn, changes);
  }
  // The two names that stand on all iterators and can be given something else there.
  for (const name of ['constructor', Symbol.toStringTag]) {
    const pair = realm.iterator.shape.names.includes(name) ? realm.iterator.own(name)?.value : null;
    if (pair instanceof Accessor && pair.set instanceof Obj) library.set(pair.set, { after: ({ self, id }) => void (self instanceof Obj && writePlace(self, name, id)) });
  }
  const buffer = behind('ArrayBuffer');
  say(buffer, { resize: changes, transfer: changes, transferToFixedLength: changes });
  return library;
}
