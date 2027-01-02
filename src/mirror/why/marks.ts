/**
 * # Where a value lies
 *
 * A value may lie in an object for a long time before somebody reads it. So every object carries a mark that says for each of its places
 * which event wrote it last. Most places were filled when the object was made, and for all these one number is enough.
 *
 * Typed arrays that look at the same memory have to see each other's marks. There the mark belongs to the memory, and it is kept for each
 * of its bytes where the widths differ.
 */

import { Row, Store } from '../machine/builtins/memory.ts';
import { isProxy } from '../machine/builtins/proxies.ts';
import { isCallable, keyOf, List, Obj, type Key, type Value } from '../machine/values.ts';
import { KIND, type Trail } from './trail.ts';

/** What an iterator gives out of a list or a Map. */
export type Gives = 'keys' | 'values' | 'entries';

export class Mark {
  /** Made everything of which nothing else is said. */
  base: number;
  places: Map<Key, number> | null = null;
  /** For a list: what wrote each place. 0 for the base. */
  row: number[] | null = null;
  /** What changed the length last. */
  size = 0;
  /** What moved things to other places last, or for an iterator, what brought it to where it is. */
  moved = 0;
  /** For a Map or a Set: what wrote each entry. */
  entries: Map<Value, number> | null = null;
  /** For a Map: what the name of each entry is from. What it came to has nothing to do with that. */
  names: Map<Value, number> | null = null;
  /** For an iterator: what it goes through. Then `size` counts how far it is. */
  behind: Obj | null = null;
  gives: Gives = 'values';
  /** Goes through the names of a Map at the same pace, since one cannot tell from a value which entry it was in. */
  pace: Iterator<Value> | null = null;
  /** For a piece of memory: what wrote each number in it. */
  written: Written | null = null;
  /** What closed it, so that nothing more can be added or changed. */
  closed = 0;
  /** Stands for all of this at once, until something changes. */
  whole = 0;
  constructor(base: number) {
    this.base = base;
  }
}

/** Of a piece of memory: which event wrote each number in it, or each byte once it is read in more than one width. */
class Written {
  base: number;
  /** What those that look at it are. If they are not all the same, what one of them reads is not what the other wrote. */
  kind: string;
  isMixed = false;
  width: number;
  row: Int32Array;
  /** For each of those that look at it: what stands for all that they see. Each may see another part. */
  readonly wholes = new Map<Obj, number>();
  constructor(base: number, kind: string, width: number, bytes: number) {
    this.base = base;
    this.kind = kind;
    this.width = width;
    this.row = new Int32Array(Math.ceil(bytes / width));
  }
  /** From now on every byte counts. */
  spread(bytes: number) {
    const row = new Int32Array(bytes);
    for (let i = 0; i < bytes; i++) row[i] = this.row[Math.floor(i / this.width)];
    this.row = row;
    this.width = 1;
  }
}

/** Something with something in it, which was not written out as a function. */
export const isThing = (value: Value): value is Obj => value instanceof Obj && !isCallable(value);
/** What a value means as a name, if that can be said without asking anybody. */
export const simpleKey = (name: Value): Key | null => (typeof name === 'string' || typeof name === 'number' ? keyOf(name) : typeof name === 'symbol' ? name : name instanceof Obj ? null : String(name));

export const markOf = (object: Obj): Mark => (object.mark ??= new Mark(0)) as Mark;
/** For one that was just made. A typed array may have been made together with its memory. */
export function markNew(object: Obj, base: number) {
  object.mark = new Mark(base);
  if (object instanceof Row) object.store.mark ??= new Mark(base);
}

/** What someone sees of a piece of memory, as so many numbers of so many bytes each. */
type Stretch = { kind: string; store: Store; offset: number; size: number; length: number };
/** Null for everything that is not about memory. A DataView and the memory itself count in bytes. */
function stretchOf(object: Obj): Stretch | null {
  if (object instanceof Row) return { kind: object.kind, store: object.store, offset: object.offset, size: object.items.BYTES_PER_ELEMENT, length: object.items.length };
  if (object instanceof Store) return { kind: object.kind, store: object, offset: 0, size: 1, length: object.bytes.byteLength };
  if (object.kind !== 'DataView') return null;
  const { view, store } = object.inner as { view: DataView; store: Store };
  try {
    return { kind: object.kind, store, offset: view.byteOffset, size: 1, length: view.byteLength };
  } catch {
    // Its memory has become too short for it.
    return { kind: object.kind, store, offset: 0, size: 1, length: 0 };
  }
}
function writtenOf({ kind, store, size: width }: Stretch): Written {
  const { byteLength } = store.bytes;
  const mark = markOf(store);
  const found = (mark.written ??= new Written(mark.base, kind, width, byteLength));
  found.isMixed ||= found.kind !== kind;
  if (found.width !== width && found.width !== 1) found.spread(byteLength);
  if (found.row.length * found.width < byteLength) {
    const longer = new Int32Array(Math.ceil(byteLength / found.width));
    longer.set(found.row);
    found.row = longer;
  }
  return found;
}
/** Some of its numbers as places in the mark of the memory. */
const spanOf = ({ offset, size }: Stretch, from: number, to: number, { width }: Written): [number, number] => [(offset + from * size) / width, (offset + to * size) / width];
/** An event wrote these numbers. */
export function writeRow(object: Obj, from: number, to: number, id: number) {
  const stretch = stretchOf(object);
  if (!stretch) return;
  const written = writtenOf(stretch);
  written.wholes.clear();
  written.row.fill(id, ...spanOf(stretch, from, to, written));
}

/** Tells which events wrote some of its numbers. */
export function writersIn(object: Obj, first: number, end: number, tell: (id: number, isPart: boolean) => void) {
  const stretch = stretchOf(object);
  if (!stretch) return;
  const written = writtenOf(stretch);
  const [from, to] = spanOf(stretch, first, end, written);
  let last = -1;
  for (let i = from; i < to; i++) {
    const id = written.row[i] || written.base;
    if (id !== last) tell((last = id), written.isMixed || !written.row[i]);
  }
}

/**
 * Tells which events wrote a place. Most have one. A number that was written byte by byte has several, and nobody wrote what is not there.
 * `isPart`: what is there is not what the event itself came to, but only a part of what was made then.
 */
export function eachWriter(object: Obj, key: Key, tell: (id: number, isPart: boolean) => void): void {
  if (object instanceof Row && typeof key === 'number') return writersIn(object, key, key + 1, tell);
  for (let at: Obj | null = object; at; at = at.proto) {
    const mark = at.mark as Mark | null;
    if (at instanceof List) {
      if (key === 'length') return tell(mark?.size || mark?.base || 0, true);
      if (typeof key === 'number' && key < at.items.length) return tell(mark?.row?.[key] || mark?.base || 0, !mark?.row?.[key]);
      // That nothing is there is due to whoever said how long it is.
      if (typeof key === 'number') return tell(mark?.size || mark?.base || 0, true);
    }
    const known = mark?.places?.get(key);
    if (known !== undefined) return tell(known, false);
    // A proxy would call the program if it were asked. Whatever it says comes from there.
    if (isProxy(at)) return tell(mark?.base ?? 0, true);
    if (at.shape.find(key) >= 0) return tell(mark?.base ?? 0, true);
  }
}

/** An event wrote a property. */
export function writePlace(object: Obj, key: Key, id: number) {
  if (object instanceof Row && typeof key === 'number') return key < object.items.length ? writeRow(object, key, key + 1, id) : undefined;
  const mark = markOf(object);
  mark.whole = 0;
  if (object instanceof List && typeof key === 'number') {
    const row = (mark.row ??= []);
    // A place behind the last one makes the list longer.
    if (key >= row.length && key + 1 >= object.items.length) mark.size = id;
    while (row.length < key) row.push(0);
    row[key] = id;
  } else if (object instanceof List && key === 'length') {
    mark.size = id;
    if (mark.row) mark.row.length = Math.min(mark.row.length, object.items.length);
  }
  else (mark.places ??= new Map()).set(key, id);
}

/** What wrote each place of a list, one number for each. */
export function rowOf(list: List, length = list.items.length): number[] {
  const mark = markOf(list);
  const row = (mark.row ??= []);
  while (row.length < length) row.push(0);
  return row;
}
/** The same where it leaves the list. What the list got when it was made has no event of its own, and gets one here. */
export function idsOf(trail: Trail, list: List, length = list.items.length): number[] {
  const row = rowOf(list, length).slice(0, length);
  const { base } = markOf(list);
  let part = 0;
  return base ? row.map((id) => id || (part ||= partOf(trail, base))) : row;
}
/** An event for a part of something that was made as a whole. The same one is used as long as nothing else happens. */
export function partOf(trail: Trail, whole: number): number {
  const last = trail.get(trail.next - 1);
  if (last?.kind === KIND.taken && last.from[0] === whole) return last.id;
  const id = trail.add(KIND.taken, trail.placeOf(whole), trail.underOf(whole));
  trail.link(whole);
  return id;
}

/** The event that a value came from, if only the one is known that made it together with others. That one is less than 0 here. */
export const ownOf = (trail: Trail, id: number) => (id < 0 ? partOf(trail, -id) : id);

/** An event may have changed anything in an object. */
export function writeAll(trail: Trail, object: Obj, id: number) {
  const stretch = object instanceof Store ? null : stretchOf(object);
  if (stretch) writeRow(object, 0, stretch.length, partOf(trail, id));
  else markNew(object, id);
}

/** Every event that wrote something in an object, each at least once. */
export function eachIn(object: Obj, tell: (id: number) => void) {
  const stretch = stretchOf(object);
  if (stretch) {
    const written = writtenOf(stretch);
    const [from, to] = spanOf(stretch, 0, stretch.length, written);
    let last = 0;
    if (written.base) tell(written.base);
    for (let i = from; i < to; i++) if (written.row[i] !== last) if ((last = written.row[i])) tell(last);
  }
  const mark = object.mark as Mark | null;
  if (!mark) return;
  tell(mark.base);
  tell(mark.closed);
  tell(mark.moved);
  mark.places?.forEach(tell);
  if (mark.behind) return eachIn(mark.behind, tell);
  tell(mark.size);
  mark.row?.forEach(tell);
  mark.entries?.forEach(tell);
  mark.names?.forEach(tell);
}

/** An event that stands for everything in an object at this time, if there is one already. */
export function wholeOf(object: Obj): number {
  const stretch = stretchOf(object);
  return (stretch ? writtenOf(stretch).wholes.get(object) : (object.mark as Mark | null)?.whole) ?? 0;
}
export function keepWhole(object: Obj, id: number) {
  const stretch = stretchOf(object);
  if (stretch) writtenOf(stretch).wholes.set(object, id);
  else markOf(object).whole = id;
}
