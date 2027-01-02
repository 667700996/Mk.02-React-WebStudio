/**
 * # What a program holds in its hands
 *
 * Numbers, texts and the other simple values are taken from the machine below as they are. Objects are not: how one keeps its properties,
 * whom it asks for those that it does not have and what happens when one is written is all worked out here.
 *
 * Most objects of a program are alike. So an object does not know the names of its properties, it has a shape that does, and a row of
 * values. Two objects that came to have the same names in the same order share the shape, and whoever has found `x` in one of them
 * knows its place in the other without looking. An object that is used as a list of many names, or that loses one, gets a shape of its own.
 *
 * A name that is a whole number, such as the places of a list, is kept as a number everywhere. Nobody ever has to ask whether '7' is 7.
 */

import type { FunctionCode, Machine } from './frame.ts';

export type Value = undefined | null | boolean | number | string | bigint | symbol | Obj;
/** A number here is always a whole one that may be a place in a list. */
export type Key = string | number | symbol;

/** What may be done to a property, and whether it is two functions instead of a value. */
export const [WRITABLE, ENUMERABLE, CONFIGURABLE, ACCESSOR] = [1, 2, 4, 8];
/** What a property can do that was simply written. */
export const OPEN = WRITABLE | ENUMERABLE | CONFIGURABLE;
/** What the properties of built-in objects can do: nobody meets them by going through the names. */
export const HIDDEN = WRITABLE | CONFIGURABLE;

export class Accessor {
  readonly get: Obj | undefined;
  readonly set: Obj | undefined;
  constructor(get: Obj | undefined, set: Obj | undefined) {
    this.get = get;
    this.set = set;
  }
}
/** One property by itself. `value` holds an Accessor if the flags say so. */
export type Property = { value: Value | Accessor; flags: number };

const LAST_PLACE = 2 ** 32 - 2;
/** More names than this, and the object is a list of names rather than a thing of some kind. */
const MANY = 48;

/** The one way in which a name is written. */
export function keyOf(name: string | number): Key {
  if (typeof name === 'number') return name >= 0 && name <= LAST_PLACE && Math.floor(name) === name ? name + 0 : String(name);
  const first = name.charCodeAt(0);
  if (first < 48 || first > 57 || name.length > 10) return name;
  const number = Number(name);
  return number <= LAST_PLACE && Number.isInteger(number) && String(number) === name ? number : name;
}

export class Shape {
  /** Where each name stands in the row of values. Worked out when somebody asks. */
  private places: Map<Key, number> | null = null;
  private next: Map<Key, Shape[]> | null = null;
  /** Whether it belongs to one object only and may be changed. */
  readonly isOwn: boolean;
  readonly names: Key[];
  readonly flags: number[];

  constructor(isOwn: boolean, names: Key[] = [], flags: number[] = []) {
    this.isOwn = isOwn;
    this.names = names;
    this.flags = flags;
  }

  find(key: Key): number {
    if (!this.places) {
      this.places = new Map();
      for (let i = 0; i < this.names.length; i++) this.places.set(this.names[i], i);
    }
    return this.places.get(key) ?? -1;
  }

  /** The shape with one name more. All objects that get the same one end up with the same shape. */
  with(key: Key, flags: number): Shape {
    if (this.isOwn) {
      this.places?.set(key, this.names.length);
      this.names.push(key);
      this.flags.push(flags);
      return this;
    }
    if (this.names.length >= MANY) return this.apart().with(key, flags);
    const known: Shape[] = (this.next ??= new Map()).get(key) ?? [];
    let found = known.find((each) => each.flags[each.flags.length - 1] === flags);
    if (!found) {
      known.push((found = new Shape(false, [...this.names, key], [...this.flags, flags])));
      this.next.set(key, known);
    }
    return found;
  }

  /** The same names for one object alone. */
  apart = () => new Shape(true, [...this.names], [...this.flags]);

  changed(place: number, flags: number): Shape {
    const shape = this.isOwn ? this : this.apart();
    shape.flags[place] = flags;
    return shape;
  }

  without(place: number): Shape {
    const shape = this.isOwn ? this : this.apart();
    shape.names.splice(place, 1);
    shape.flags.splice(place, 1);
    shape.places = null;
    return shape;
  }
}
const EMPTY = new Shape(false);

/** An object. Lists, functions and a few others answer some of the questions in a way of their own. */
export class Obj {
  proto: Obj | null;
  /** What it is at heart, whatever its properties say. */
  readonly kind: string;
  shape: Shape = EMPTY;
  values: (Value | Accessor)[] = [];
  isOpen = true;
  /** What only the built-in functions of its kind may see: the entries of a Map, the time of a Date. */
  inner: unknown = undefined;
  /** What only the class that made it may see, by its private names. */
  secrets: Map<PrivateName, Property> | null = null;
  /** What somebody who follows the run has to say about it. */
  mark: object | null = null;

  constructor(proto: Obj | null, kind = 'Object') {
    this.proto = proto;
    this.kind = kind;
  }

  own(key: Key): Property | null {
    const place = this.shape.find(key);
    return place < 0 ? null : { value: this.values[place], flags: this.shape.flags[place] };
  }

  /** Gives it a property, whatever was there before. Whoever calls has made sure that it may. */
  put(key: Key, value: Value | Accessor, flags = OPEN) {
    const place = this.shape.find(key);
    if (place < 0) {
      this.shape = this.shape.with(key, flags);
      this.values.push(value);
    } else {
      this.values[place] = value;
      if (this.shape.flags[place] !== flags) this.shape = this.shape.changed(place, flags);
    }
  }

  /** As defineProperty does it. False if it must not be. */
  define(key: Key, next: Partial<Property> & { has: number }): boolean {
    const now = this.own(key);
    const flags = next.flags ?? 0;
    if (!now) {
      if (!this.isOpen) return false;
      this.put(key, next.value, flags);
      return true;
    }
    // What was not mentioned stays as it is.
    const both = (now.flags & ~next.has) | (flags & next.has);
    const swaps = ('value' in next || (next.has & WRITABLE) !== 0) && ((flags ^ now.flags) & ACCESSOR) !== 0;
    const turned = swaps ? (both & ~ACCESSOR) | (flags & ACCESSOR) : both;
    const result = turned & ACCESSOR ? turned & ~WRITABLE : turned;
    if (!(now.flags & CONFIGURABLE)) {
      const loosens = (result & CONFIGURABLE) !== 0 || ((result ^ now.flags) & ENUMERABLE) !== 0 || swaps;
      const rewrites = !(now.flags & ACCESSOR) && !(now.flags & WRITABLE) && ((result & WRITABLE) !== 0 || ('value' in next && !Object.is(next.value, now.value)));
      const redirects = (now.flags & ACCESSOR) !== 0 && 'value' in next && !sameAccessor(now.value as Accessor, next.value as Accessor);
      if (loosens || rewrites || redirects) return false;
    }
    let value = 'value' in next ? next.value : swaps ? undefined : now.value;
    if (value instanceof Accessor && now.value instanceof Accessor) value = new Accessor(value.get ?? now.value.get, value.set ?? now.value.set);
    this.put(key, value, result);
    return true;
  }

  has(machine: Machine, key: Key): boolean {
    return this.own(key) !== null || (this.proto?.has(machine, key) ?? false);
  }

  get(machine: Machine, key: Key, self: Value = this): Value {
    const place = this.shape.find(key);
    if (place < 0) return this.proto?.get(machine, key, self);
    const value = this.values[place];
    return value instanceof Accessor ? (value.get ? machine.call(value.get, self, []) : undefined) : value;
  }

  /** Whether it keeps some of its properties elsewhere than in the row of values. */
  get isStrange(): boolean {
    return false;
  }

  /** False if it must not be written. */
  set(machine: Machine, key: Key, value: Value, self: Value = this): boolean {
    const now = this.own(key);
    if (!now) {
      if (this.proto) return this.proto.set(machine, key, value, self);
      return setOn(self, key, value);
    }
    if (now.value instanceof Accessor) {
      if (!now.value.set) return false;
      machine.call(now.value.set, self, [value]);
      return true;
    }
    return (now.flags & WRITABLE) !== 0 && setOn(self, key, value);
  }

  delete(key: Key): boolean {
    const place = this.shape.find(key);
    if (place < 0) return true;
    if (!(this.shape.flags[place] & CONFIGURABLE)) return false;
    this.shape = this.shape.without(place);
    this.values.splice(place, 1);
    return true;
  }

  /** Gives it another line. False if it must not have it. */
  follow(line: Obj | null): boolean {
    if (this.proto === line) return true;
    if (!this.isOpen) return false;
    // One that answers this in its own way is a proxy, and nobody looks past it.
    for (let at = line; at && at.follow === Obj.prototype.follow; at = at.proto) if (at === this) return false;
    this.proto = line;
    return true;
  }
  /** Lets it have no further properties. False if it refuses. */
  close(): boolean {
    this.isOpen = false;
    return true;
  }

  /** The numbers first and in order, then the texts in the order in which they came, then the symbols. */
  keys(): Key[] {
    const { names } = this.shape;
    const numbers = names.filter((name) => typeof name === 'number').sort((a, b) => a - b);
    return [...numbers, ...names.filter((name) => typeof name === 'string'), ...names.filter((name) => typeof name === 'symbol')];
  }
}

const sameAccessor = (now: Accessor, next: Accessor) =>
  next instanceof Accessor && (next.get === undefined || next.get === now.get) && (next.set === undefined || next.set === now.set);

/** The last step of writing: the property comes to the object that was spoken of, and not to the one that had it in its line. */
function setOn(self: Value, key: Key, value: Value): boolean {
  if (!(self instanceof Obj)) return false;
  const now = self.own(key);
  if (!now) return self.define(key, { value, flags: OPEN, has: OPEN });
  return !(now.value instanceof Accessor) && (now.flags & WRITABLE) !== 0 && self.define(key, { value, has: 0 });
}

/** In a list, a place where nothing is, which is not the same as one that holds undefined. */
/** The longest list that there is here. */
const LONGEST = 2 ** 24;
export const HOLE = Symbol('hole') as unknown as undefined;

export class List extends Obj {
  items: Value[];
  /** Whether `length` may still be changed. */
  isLoose = true;

  constructor(proto: Obj | null, items: Value[] = []) {
    super(proto, 'Array');
    this.items = items;
  }

  override get isStrange() {
    return true;
  }
  override own(key: Key): Property | null {
    if (typeof key === 'number') {
      const value = key < this.items.length ? this.items[key] : HOLE;
      return value === HOLE ? super.own(key) : { value, flags: OPEN };
    }
    return key === 'length' ? { value: this.items.length, flags: this.isLoose ? WRITABLE : 0 } : super.own(key);
  }
  override get(machine: Machine, key: Key, self: Value = this): Value {
    if (typeof key === 'number') {
      const value = key < this.items.length ? this.items[key] : HOLE;
      if (value !== HOLE) return value;
    } else if (key === 'length') return this.items.length;
    return super.get(machine, key, self);
  }
  override set(machine: Machine, key: Key, value: Value, self: Value = this): boolean {
    if (self === this && typeof key === 'number' && key < this.items.length && this.items[key] !== HOLE) {
      this.items[key] = value;
      return true;
    }
    return super.set(machine, key, value, self);
  }
  override define(key: Key, next: Partial<Property> & { has: number }): boolean {
    if (key === 'length') {
      if (((next.flags ?? 0) & next.has & ~WRITABLE) !== 0) return false;
      if ('value' in next) {
        if (Number(next.value) !== this.items.length && !this.isLoose) return false;
        this.resize(next.value as Value);
      }
      if (next.has & WRITABLE) {
        if (next.flags! & WRITABLE && !this.isLoose) return false;
        this.isLoose &&= (next.flags! & WRITABLE) !== 0;
      }
      return true;
    }
    if (typeof key !== 'number' || super.own(key)) return super.define(key, next);
    if (key >= this.items.length && !this.isLoose) return false;
    const isPlain = (next.has & OPEN) === OPEN ? next.flags === OPEN : key < this.items.length && this.items[key] !== HOLE && !(next.has & OPEN & ~(next.flags ?? 0));
    if (!isPlain || next.value instanceof Accessor || !this.isOpen) {
      // A place with a rule of its own is kept among the names, and in the row there is a hole.
      const now = this.own(key);
      if (key >= this.items.length) this.resize(key + 1);
      this.items[key] = HOLE;
      if (now) super.put(key, now.value, now.flags);
      const done = super.define(key, next);
      if (!done && now) this.back(key);
      return done;
    }
    if ('value' in next || key >= this.items.length || this.items[key] === HOLE) this.place(key, next.value as Value);
    return true;
  }
  private back(key: number) {
    this.items[key] = super.own(key)!.value as Value;
    super.delete(key);
  }
  override put(key: Key, value: Value | Accessor, flags = OPEN) {
    if (typeof key === 'number' && flags === OPEN && !(value instanceof Accessor) && !super.own(key)) this.place(key, value);
    else super.put(key, value, flags);
  }
  override delete(key: Key): boolean {
    if (key === 'length') return false;
    if (typeof key !== 'number' || super.own(key)) return super.delete(key);
    if (key < this.items.length) this.items[key] = HOLE;
    return true;
  }
  override keys(): Key[] {
    const places: Key[] = [];
    const named = super.keys();
    for (let i = 0; i < this.items.length; i++) if (this.items[i] !== HOLE || super.own(i)) places.push(i);
    return [...places, 'length', ...named.filter((key) => typeof key !== 'number')];
  }

  place(at: number, value: Value) {
    if (at > this.items.length) this.resize(at);
    this.items[at] = value;
  }
  /** Gaps take room here like everything else, so a list that is nearly all gaps cannot be as long as elsewhere. */
  resize(asked: Value) {
    const { items } = this;
    const length = Number(asked);
    if (length >>> 0 !== length) throw new RangeError('Invalid array length');
    if (length > LONGEST) throw new RangeError(`This machine makes no list longer than ${LONGEST}`);
    if (length < items.length) items.length = length;
    while (items.length < length) items.push(HOLE);
  }
}

/** A list, or a proxy that stands before one. */
export const isList = (value: unknown): value is Obj => value instanceof Obj && value.kind === 'Array';

/** A name that begins with #. Every time its class is evaluated it is another. */
export class PrivateName {
  readonly name: string;
  constructor(name: string) {
    this.name = name;
  }
}

/** A variable that more than one function can reach. */
export class Cell {
  value: Value;
  /** For whoever follows the run: what wrote it. */
  mark = 0;
  constructor(value: Value) {
    this.value = value;
  }
}

/** What a function knows about how it was called. The arrows inside it share this, for `this` and `arguments` are not their own. */
export type Context = {
  self: Value;
  /** What stood behind `new`. */
  target: Value;
  args: Value[];
  /** What it calls `arguments`, once it has asked for them. */
  list?: Obj;
  /** The function itself, whose home says where `super` begins. */
  callee: Func;
  /** For whoever follows the run: where `self` is from. */
  mark?: number;
};

export class Func extends Obj {
  readonly code: FunctionCode;
  readonly cells: Cell[];
  /** For an arrow, that of the function around it. */
  readonly context: Context | null;
  /** The object it was written in as a method. */
  home: Obj | null = null;
  /** For a class: gives a new object its fields. */
  fields: Func | null = null;
  /** For a class: the private methods that its objects get. */
  secretMethods: { name: PrivateName; property: Property }[] = [];

  constructor(proto: Obj | null, code: FunctionCode, cells: Cell[], context: Context | null) {
    super(proto, 'Function');
    this.code = code;
    this.cells = cells;
    this.context = context;
  }
}

/** `target` is what stood behind `new`, or undefined after an ordinary call. */
export type NativeBody = (machine: Machine, self: Value, args: Value[], target: Obj | undefined) => Value;
export class Native extends Obj {
  readonly run: NativeBody;
  /** Whether it may stand behind `new`. */
  readonly isClass: boolean;
  constructor(proto: Obj | null, run: NativeBody, isClass = false) {
    super(proto, 'Function');
    this.run = run;
    this.isClass = isClass;
  }
}

type Callable = Func | Native;
export const isCallable = (value: Value | Accessor): value is Callable => value instanceof Func || value instanceof Native;
export const isConstructor = (value: Value): value is Callable => (value instanceof Func ? value.code.makes : value instanceof Native && value.isClass);
