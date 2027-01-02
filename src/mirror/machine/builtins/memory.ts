/**
 * # Numbers in a row
 *
 * A list can hold anything. A typed array holds numbers of one kind, and they lie in a piece of memory that others may look at as well,
 * in another width or from another place. The engines of this site keep nearly everything in such rows.
 *
 * So the memory is real. A row of the program stands for one of the machine below, and a number is read from it or written into it
 * without a detour. What the program can see of it is worked out here: which class a result gets, when a function of the program is
 * asked, in which order things are turned into numbers. Where a method only moves numbers about, the machine below moves them.
 *
 * There are eleven kinds of rows, or twelve where the machine below knows numbers of 16 bits with a point. Each is a name and nothing else.
 * How wide its numbers are and what becomes of one that does not fit follow from it.
 */

import { nameOf, toLength, toNumber, toPlace, toSimple, toText, toWhole } from '../convert.ts';
import type { Machine, Method } from '../frame.ts';
import {
  ACCESSOR, CONFIGURABLE, HIDDEN, isCallable, isConstructor, Obj, OPEN, type Accessor, type Key, type Native, type Property, type Value,
} from '../values.ts';

/** One kind speaks for all, because TypeScript cannot call a method on any of several. In two of them the numbers are BigInts. */
type Numbers = Float64Array;
type HostRow = { new (from: unknown, offset?: number, length?: number): Numbers; BYTES_PER_ELEMENT: number };
type HostBuffer = { new (size: number, options?: { maxByteLength: number }): ArrayBuffer; prototype: object };

/** What all rows of one kind have in common. `turn` makes a number for it out of anything. */
type Kind = { name: string; Host: HostRow; isBig: boolean; line: Obj; maker: Native | null; turn: (value: Value) => number };

const KINDS = [
  'Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'Float16Array', 'Float32Array', 'Float64Array',
  'BigInt64Array', 'BigUint64Array',
];
/** Not every machine below has all of them. */
const below = <Host>(name: string) => (globalThis as unknown as Record<string, Host | undefined>)[name];
type Methods = Record<string, (...args: readonly unknown[]) => Value | object>;
/** Calls a method of the machine below by its name. */
const ask = (on: object, name: string, args: readonly unknown[]) => (on as Methods)[name](...args);

/** A piece of memory. */
export class Store extends Obj {
  readonly bytes: ArrayBuffer;
  constructor(proto: Obj, kind: string, bytes: ArrayBuffer) {
    super(proto, kind);
    this.bytes = bytes;
  }
}

/** Whether a name is a number. Of those a row has the ones that are places in it, and the others it has not, whatever its line says. */
function isNumeric(key: Key): boolean {
  if (typeof key !== 'string') return typeof key === 'number';
  const first = key.charCodeAt(0);
  // A digit, a minus, and the first letters of Infinity and NaN. Nearly every name ends here.
  return (first < 58 || first === 73 || first === 78) && (key === '-0' || String(Number(key)) === key);
}

/** Counted by hand, as a row whose memory is gone does not let anybody go through it. */
const placesOf = ({ length }: Numbers) => Array.from({ length }, (_, i) => i);

/** A typed array. */
export class Row extends Obj {
  readonly of: Kind;
  readonly items: Numbers;
  readonly store: Store;
  /** Where it begins in its memory, also when that has become too short for it. */
  readonly offset: number;
  /** Whether it grows with its memory. */
  readonly follows: boolean;

  constructor(proto: Obj, of: Kind, items: Numbers, store: Store, follows = false) {
    super(proto, of.name);
    this.of = of;
    this.items = items;
    this.store = store;
    this.offset = items.byteOffset;
    this.follows = follows;
  }

  override get isStrange() {
    return true;
  }
  override own(key: Key): Property | null {
    if (!isNumeric(key)) return super.own(key);
    const value = typeof key === 'number' ? this.items[key] : undefined;
    return value === undefined ? null : { value, flags: OPEN };
  }
  override has(machine: Machine, key: Key): boolean {
    return isNumeric(key) ? this.own(key) !== null : super.has(machine, key);
  }
  override get(machine: Machine, key: Key, self: Value = this): Value {
    if (typeof key === 'number') return this.items[key];
    return isNumeric(key) ? undefined : super.get(machine, key, self);
  }
  override set(machine: Machine, key: Key, value: Value, self: Value = this): boolean {
    if (typeof key === 'number' && typeof value === 'number' && self === this && !this.of.isBig) {
      this.items[key] = value;
      return true;
    }
    if (!isNumeric(key)) return super.set(machine, key, value, self);
    if (self !== this) return this.own(key) === null || super.set(machine, key, value, self);
    this.write(key, value);
    return true;
  }
  override define(key: Key, next: Partial<Property> & { has: number }): boolean {
    if (!isNumeric(key)) return super.define(key, next);
    const { flags = 0, has } = next;
    if (!this.own(key) || flags & ACCESSOR || has & OPEN & ~flags) return false;
    if ('value' in next) this.write(key, next.value as Value);
    return true;
  }
  override put(key: Key, value: Value | Accessor, flags = OPEN) {
    if (isNumeric(key)) this.write(key, value as Value);
    else super.put(key, value, flags);
  }
  override delete(key: Key): boolean {
    return isNumeric(key) ? this.own(key) === null : super.delete(key);
  }
  override keys(): Key[] {
    return [...placesOf(this.items), ...super.keys()];
  }
  /** The value is turned into a number even if there is no such place, for that may be seen. */
  private write(key: Key, value: Value) {
    const number = this.of.turn(value);
    if (typeof key === 'number') this.items[key] = number;
  }
}

const rowIn = (machine: Machine, value: Value): Row =>
  (value instanceof Row ? value : machine.fail('TypeError', `${nameOf(value)} is not a typed array`));
/** The same for one that is about to be used, and so must still have its memory. */
function working(machine: Machine, value: Value): Row {
  const row = rowIn(machine, value);
  // One without places may have lost it. Only the machine below knows, and then it refuses this.
  if (!row.items.length) machine.borrow(() => row.items.keys());
  return row;
}

/** Something that the program reads like a value, but that is worked out each time. */
function tell(machine: Machine, target: Obj, key: string | symbol, read: (self: Value) => Value) {
  const name = typeof key === 'symbol' ? `[${key.description}]` : key;
  target.put(key, machine.accessor(machine.native(`get ${name}`, 0, (_, self) => read(self))), CONFIGURABLE | ACCESSOR);
}

/** The class with which a method makes its result: that of the object itself, unless this names another. */
function makerFor(machine: Machine, one: Obj, usual: Obj): Obj {
  const own = one.get(machine, 'constructor');
  if (own === undefined) return usual;
  if (!(own instanceof Obj)) return machine.fail('TypeError', 'The .constructor property is not an object');
  const other = own.get(machine, Symbol.species);
  if (other === undefined || other === null) return usual;
  return isConstructor(other) ? other : machine.fail('TypeError', 'object.constructor[Symbol.species] is not a constructor');
}

function toBig(machine: Machine, value: Value): bigint {
  const simple = toSimple(machine, value, 'number');
  if (typeof simple === 'number') return machine.fail('TypeError', `Cannot convert ${simple} to a BigInt`);
  return machine.borrow(() => BigInt(simple as string));
}

export function addMemory(machine: Machine) {
  addStores(machine);
  const kinds = addRows(machine);
  addView(machine, kinds);
  addAtomics(machine);
}

function addStores(machine: Machine) {
  const { realm } = machine;
  const stores = [
    { name: 'ArrayBuffer', traits: { byteLength: 'byteLength', maxByteLength: 'maxByteLength', resizable: 'resizable', detached: 'detached' }, changes: { resize: 1, transfer: 0, transferToFixedLength: 0 } },
    // There is nobody here to share with, so this is memory like any other. Many pages could not get real shared memory from their browser.
    { name: 'SharedArrayBuffer', traits: { byteLength: 'byteLength', maxByteLength: 'maxByteLength', growable: 'resizable' }, changes: {} },
  ];
  const Host = ArrayBuffer as unknown as HostBuffer;
  for (const { name, traits, changes } of stores) {
    const line = (realm[name] = new Obj(realm.object));
    const bytesOf = (self: Value, what: string) => (self instanceof Store && self.kind === name ? self.bytes
      : machine.fail('TypeError', `Method ${name}.prototype.${what} called on incompatible receiver ${nameOf(self)}`));
    const maker = machine.offer(name, 1, line, (_, __, [length, options], target) => {
      if (!target) return machine.fail('TypeError', `Constructor ${name} requires 'new'`);
      const size = toWhole(machine, length);
      const most = options instanceof Obj ? options.get(machine, 'maxByteLength') : undefined;
      const limit = most === undefined ? undefined : { maxByteLength: toWhole(machine, most) };
      return new Store(machine.lineOf(target, line), name, machine.borrow(() => new Host(size, limit)));
    });
    tell(machine, maker, Symbol.species, (self) => self);
    line.put(Symbol.toStringTag, name, CONFIGURABLE);

    for (const [trait, its] of Object.entries(traits)) if (its in Host.prototype) tell(machine, line, trait, (self) => bytesOf(self, trait)[its as 'byteLength']);
    for (const [change, length] of Object.entries(changes)) {
      if (!(change in Host.prototype)) continue;
      machine.equip(line, { [change]: [length, (_, self, [size]) => {
        const bytes = bytesOf(self, change);
        const wanted = size === undefined ? [] : [toWhole(machine, size)];
        const moved = machine.borrow(() => ask(bytes, change, wanted)) as ArrayBuffer | undefined;
        return moved && new Store(line, name, moved);
      }] });
    }
    if (name === 'SharedArrayBuffer' && 'resize' in Host.prototype) machine.equip(line, { grow: [1, (_, self, [size]) => {
      const bytes = bytesOf(self, 'grow');
      const wanted = toWhole(machine, size);
      if (bytes.resizable && wanted < bytes.byteLength) machine.fail('RangeError', `SharedArrayBuffer.prototype.grow: Invalid length parameter`);
      machine.borrow(() => bytes.resize(wanted));
      return undefined;
    }] });
    machine.equip(line, { slice: [2, (_, self, [start, end]) => {
      const bytes = bytesOf(self, 'slice');
      const from = toPlace(machine, start, bytes.byteLength);
      const to = toPlace(machine, end, bytes.byteLength, bytes.byteLength);
      const part = machine.borrow(() => bytes.slice(from, to));
      const other = makerFor(machine, self as Obj, maker);
      if (other === maker) return new Store(line, name, part);
      const made = machine.construct(other, [part.byteLength]);
      const isFit = made !== self && bytesOf(made, 'slice').byteLength >= part.byteLength;
      if (!isFit) machine.fail('TypeError', 'Species constructor did not return a new buffer that is large enough');
      machine.borrow(() => new Uint8Array((made as Store).bytes).set(new Uint8Array(part)));
      return made;
    }] });
  }
}

/**
 * Methods in which no function of the program has a say. Behind the number of arguments that each speaks of stands what these are:
 * a whole number, one that may be missing, a number for the row, a text, or any value, which is then looked for as it is.
 */
const PLAIN: Record<string, [length: number, ...wants: ('whole' | 'end' | 'number' | 'text' | 'value')[]]> = {
  at: [1, 'whole'], copyWithin: [2, 'whole', 'whole', 'end'], fill: [1, 'number', 'whole', 'end'], reverse: [0], toReversed: [0], with: [2, 'whole', 'number'],
  includes: [1, 'value', 'whole'], indexOf: [1, 'value', 'whole'], lastIndexOf: [1, 'value', 'whole'], join: [1, 'text'],
};
/** Methods that ask a function of the program about one number after the other, and differ in what they make of the answers. */
const ASKING = ['forEach', 'some', 'every', 'find', 'findIndex', 'findLast', 'findLastIndex'];

function addRows(machine: Machine): Kind[] {
  const { realm } = machine;
  const line = new Obj(realm.object);
  const parent = machine.native('TypedArray', 0, () => machine.fail('TypeError', 'Abstract class TypedArray not directly constructable'), true);
  parent.put('prototype', line, 0);
  line.put('constructor', parent, HIDDEN);
  tell(machine, parent, Symbol.species, (self) => self);

  const rowOf = (of: Kind, items: Numbers, behind = of.line) =>
    new Row(behind, of, items, new Store(realm.ArrayBuffer, 'ArrayBuffer', items.buffer as ArrayBuffer));
  const turnOf = (turn: Value) => (isCallable(turn) ? turn : machine.fail('TypeError', `${nameOf(turn)} is not a function`));

  /** All that is in something, whether it can be gone through or is only counted like a list. */
  function taken(source: Value): Value[] {
    const from = machine.objectOf(source);
    const values: Value[] = [];
    if ((from.get(machine, Symbol.iterator) ?? null) !== null) machine.each(source, (value) => void values.push(value));
    else for (let i = 0, length = toLength(machine, from.get(machine, 'length')); i < length; i++) values.push(from.get(machine, i));
    return values;
  }
  /** Has a class of the program make a row that is to take `count` numbers. */
  function room(maker: Value, count: number, args: Value[] = [count]): Row {
    const made = working(machine, machine.construct(maker, args));
    if (made.items.length < count) machine.fail('TypeError', 'Derived TypedArray constructor created an array which was too small');
    return made;
  }
  function another(row: Row, count: number, args?: Value[]): Row {
    const made = room(makerFor(machine, row, row.of.maker!), count, args);
    if (made.of.isBig !== row.of.isBig) machine.fail('TypeError', 'Content type of the result differs from that of the source');
    return made;
  }
  function begin(of: Kind, [first, offset, length]: Value[], behind: Obj): Row {
    if (first instanceof Store) {
      const from = toWhole(machine, offset);
      const size = of.Host.BYTES_PER_ELEMENT;
      if (!(from >= 0 && from % size === 0)) machine.fail('RangeError', `start offset of ${of.name} should be a multiple of ${size} and not below zero`);
      const count = length === undefined ? undefined : toWhole(machine, length);
      const items = machine.borrow(() => new of.Host(first.bytes, from, count));
      const canGrow = first.bytes.resizable || (first.bytes as unknown as { growable?: boolean }).growable;
      return new Row(behind, of, items, first, count === undefined && canGrow);
    }
    const given = first instanceof Row ? first.items
      : first instanceof Obj ? taken(first).map((value) => of.turn(value)) : toWhole(machine, first);
    return rowOf(of, machine.borrow(() => new of.Host(given)), behind);
  }

  machine.equip(parent, {
    from: [1, (_, self, [source, turn, on]) => {
      if (!isConstructor(self)) return machine.fail('TypeError', `${nameOf(self)} is not a constructor`);
      const change = turn === undefined ? null : turnOf(turn);
      const values = taken(source);
      const made = room(self, values.length);
      values.forEach((value, i) => made.set(machine, i, change ? machine.call(change, on, [value, i]) : value));
      return made;
    }],
    of: [0, (_, self, values) => {
      const made = room(self, values.length);
      values.forEach((value, i) => made.set(machine, i, value));
      return made;
    }],
  });

  for (const [name, [length, ...wants]] of Object.entries(PLAIN)) {
    machine.equip(line, { [name]: [length, (_, self, args) => {
      const row = working(machine, self);
      if (!row.items.length && wants[0] === 'value') return name === 'includes' ? false : -1;
      const given = args.slice(0, wants.length).map((value, i) => {
        if (wants[i] === 'whole') return toWhole(machine, value);
        if (wants[i] === 'number') return row.of.turn(value);
        if (wants[i] === 'value' || value === undefined) return value;
        return wants[i] === 'text' ? toText(machine, value) : toWhole(machine, value);
      });
      const result = machine.borrow(() => ask(row.items, name, given));
      return result === row.items ? row : ArrayBuffer.isView(result) ? rowOf(row.of, result as Numbers) : (result as Value);
    }] });
  }
  // What a function of the program throws goes through the machine below untouched, so nothing is borrowed here.
  for (const name of ASKING) {
    machine.equip(line, { [name]: [1, (_, self, [turn, on]) => {
      const row = working(machine, self);
      const judge = turnOf(turn);
      return ask(row.items, name, [(value: number, i: number) => machine.call(judge, on, [value, i, row])]) as Value;
    }] });
  }
  for (const name of ['reduce', 'reduceRight']) {
    machine.equip(line, { [name]: [1, (_, self, [turn, ...first]) => {
      const row = working(machine, self);
      const join = turnOf(turn);
      if (!row.items.length && !first.length) machine.fail('TypeError', 'Reduce of empty array with no initial value');
      const step = (sum: Value, value: number, i: number) => machine.call(join, undefined, [sum, value, i, row]);
      return ask(row.items, name, [step, ...first.slice(0, 1)]) as Value;
    }] });
  }
  for (const name of ['sort', 'toSorted'] as const) {
    machine.equip(line, { [name]: [1, (_, self, [turn]) => {
      if (turn !== undefined && !isCallable(turn)) machine.fail('TypeError', 'The comparison function must be either a function or undefined');
      const row = working(machine, self);
      const order = turn === undefined ? undefined : (a: number, b: number) => toNumber(machine, machine.call(turn, undefined, [a, b]));
      const result = row.items[name](order);
      return result === row.items ? row : rowOf(row.of, result);
    }] });
  }
  for (const name of ['keys', 'entries', 'values'] as const) {
    machine.equip(line, { [name]: [0, (_, self) => {
      const row = working(machine, self);
      const walk = new Obj(realm.listIterator, 'Array Iterator');
      let i = 0;
      walk.inner = () => {
        if (i >= working(machine, row).items.length) return null;
        const at = i++;
        return { value: name === 'keys' ? at : name === 'values' ? row.items[at] : machine.list([at, row.items[at]]) };
      };
      return walk;
    }] });
  }
  line.put(Symbol.iterator, line.own('values')!.value, HIDDEN);

  machine.equip(line, {
    map: [1, (_, self, [turn, on]) => {
      const row = working(machine, self);
      const change = turnOf(turn);
      const { length } = row.items;
      const made = another(row, length);
      for (let i = 0; i < length; i++) made.set(machine, i, machine.call(change, on, [row.items[i], i, row]));
      return made;
    }],
    filter: [1, (_, self, [turn, on]) => {
      const row = working(machine, self);
      const judge = turnOf(turn);
      const kept = placesOf(row.items).map((i) => [row.items[i], machine.call(judge, on, [row.items[i], i, row])]).filter(([, isKept]) => isKept);
      const made = another(row, kept.length);
      kept.forEach(([value], i) => made.set(machine, i, value));
      return made;
    }],
    slice: [2, (_, self, [start, end]) => {
      const row = working(machine, self);
      const { length } = row.items;
      const from = toPlace(machine, start, length);
      const to = Math.max(from, toPlace(machine, end, length, length));
      const made = another(row, to - from);
      if (to > from) machine.borrow(() => working(machine, made).items.set(working(machine, row).items.subarray(from, to)));
      return made;
    }],
    subarray: [2, (_, self, [start, end]) => {
      const row = rowIn(machine, self);
      const { length, BYTES_PER_ELEMENT } = row.items;
      const from = toPlace(machine, start, length);
      const count = Math.max(0, toPlace(machine, end, length, length) - from);
      return another(row, 0, [row.store, row.offset + from * BYTES_PER_ELEMENT, ...(row.follows && end === undefined ? [] : [count])]);
    }],
    set: [1, (_, self, [source, offset]) => {
      const row = rowIn(machine, self);
      const at = toWhole(machine, offset);
      if (at < 0) machine.fail('RangeError', 'offset is out of bounds');
      working(machine, row);
      if (source instanceof Row) return machine.borrow(() => row.items.set(source.items, at)) as undefined;
      const from = machine.objectOf(source);
      const length = toLength(machine, from.get(machine, 'length'));
      if (at + length > row.items.length) machine.fail('RangeError', 'offset is out of bounds');
      for (let i = 0; i < length; i++) row.set(machine, at + i, from.get(machine, i));
      return undefined;
    }],
    toString: [0, (_, self) => machine.call(machine.objectOf(self).get(machine, 'join'), self, [])] as Method,
    toLocaleString: [0, (_, self, args) => {
      const { items } = working(machine, self);
      const texts = placesOf(items).map((i) => {
        const value: Value = items[i];
        const turn = machine.kindOf(value).get(machine, 'toLocaleString', value);
        return value === undefined ? '' : toText(machine, machine.call(turn, value, args));
      });
      return texts.join(',');
    }] as Method,
  });
  for (const name of ['length', 'byteLength', 'byteOffset'] as const) tell(machine, line, name, (self) => rowIn(machine, self).items[name]);
  tell(machine, line, 'buffer', (self) => rowIn(machine, self).store);
  tell(machine, line, Symbol.toStringTag, (self) => (self instanceof Row ? self.of.name : undefined));

  return KINDS.flatMap((name) => {
    const Host = below<HostRow>(name);
    if (!Host) return [];
    const isBig = name.startsWith('Big');
    const turn = isBig ? (value: Value) => toBig(machine, value) as unknown as number : (value: Value) => toNumber(machine, value);
    const kind: Kind = { name, Host, isBig, line: new Obj(line), maker: null, turn };
    const maker = (kind.maker = machine.offer(name, 3, kind.line, (_, __, args, target) => (target ? begin(kind, args, machine.lineOf(target, kind.line))
      : machine.fail('TypeError', `Constructor ${name} requires 'new'`))));
    maker.proto = parent;
    for (const each of [maker, kind.line]) each.put('BYTES_PER_ELEMENT', Host.BYTES_PER_ELEMENT, 0);
    return [kind];
  });
}

/** Looks at memory as if it held one number of any kind at any place, in either order of its bytes. */
function addView(machine: Machine, kinds: readonly Kind[]) {
  const line = new Obj(machine.realm.object);
  type Window = { view: DataView; store: Store };
  const isView = (value: Value): value is Obj => value instanceof Obj && value.kind === 'DataView';
  const windowOf = (self: Value) => (isView(self) ? (self.inner as Window) : machine.fail('TypeError', 'this is not a DataView.'));
  machine.offer('DataView', 1, line, (_, __, [store, offset, length], target) => {
    if (!target) return machine.fail('TypeError', "Constructor DataView requires 'new'");
    if (!(store instanceof Store)) return machine.fail('TypeError', 'First argument to DataView constructor must be an ArrayBuffer');
    const from = toWhole(machine, offset);
    // The beginning has to be right before anybody asks how long it is to be.
    const open = (count?: number) => machine.borrow(() => new DataView(store.bytes, from, count));
    const all = open();
    const made = new Obj(machine.lineOf(target, line), 'DataView');
    made.inner = { view: length === undefined ? all : open(toWhole(machine, length)), store } satisfies Window;
    return made;
  });
  const memory = machine.globals.get(machine, 'ArrayBuffer') as Obj;
  machine.equip(memory, { isView: [1, (_, __, [value]) => value instanceof Row || isView(value)] });
  line.put(Symbol.toStringTag, 'DataView', CONFIGURABLE);
  tell(machine, line, 'buffer', (self) => windowOf(self).store);
  for (const name of ['byteLength', 'byteOffset'] as const) {
    tell(machine, line, name, (self) => {
      const { view } = windowOf(self);
      return machine.borrow(() => view[name]);
    });
  }
  for (const { name, turn } of kinds) {
    if (name === 'Uint8ClampedArray') continue;
    const type = name.replace('Array', '');
    machine.equip(line, {
      [`get${type}`]: [1, (_, self, [offset, isLittle]) => {
        const { view } = windowOf(self);
        const at = toWhole(machine, offset);
        return machine.borrow(() => ask(view, `get${type}`, [at, Boolean(isLittle)])) as Value;
      }],
      [`set${type}`]: [2, (_, self, [offset, value, isLittle]) => {
        const { view } = windowOf(self);
        const at = toWhole(machine, offset);
        if (at < 0 || at > Number.MAX_SAFE_INTEGER) machine.fail('RangeError', 'Offset is outside the bounds of the DataView');
        const number = turn(value);
        return machine.borrow(() => ask(view, `set${type}`, [at, number, Boolean(isLittle)])) as Value;
      }],
    });
  }
}

/** Nobody works beside a program here, so each of these is an ordinary step with the result that the standard asks for. */
function addAtomics(machine: Machine) {
  const atomics = machine.object();
  const at = (target: Value, place: Value, kinds: RegExp) => {
    const row = working(machine, target);
    if (!kinds.test(row.of.name)) machine.fail('TypeError', `Atomics cannot do this with a row of the kind ${row.of.name}`);
    const where = toWhole(machine, place);
    // Whether there is such a place is settled before anything is done with the value.
    machine.borrow(() => Atomics.load(row.items as unknown as Int32Array, where));
    return { row, where };
  };
  for (const [name, length] of Object.entries({ load: 2, store: 3, add: 3, sub: 3, and: 3, or: 3, xor: 3, exchange: 3, compareExchange: 4 })) {
    machine.equip(atomics, { [name]: [length, (_, __, [target, place, ...values]) => {
      const { row, where } = at(target, place, /^(Big)?(I|Ui)nt\d+Array/);
      const given = values.slice(0, length - 2).map((value) => row.of.turn(value));
      return machine.borrow(() => ask(Atomics, name, [row.items, where, ...given])) as Value;
    }] });
  }
  machine.equip(atomics, {
    isLockFree: [1, (_, __, [size]) => Atomics.isLockFree(toWhole(machine, size))],
    notify: [3, (_, __, [target, place, count]) => {
      const { row, where } = at(target, place, /^(Int32|BigInt64)Array/);
      const most = count === undefined ? undefined : toWhole(machine, count);
      return machine.borrow(() => Atomics.notify(row.items as unknown as Int32Array, where, most));
    }],
  });
  atomics.put(Symbol.toStringTag, 'Atomics', CONFIGURABLE);
  machine.globals.put('Atomics', atomics, HIDDEN);
}
