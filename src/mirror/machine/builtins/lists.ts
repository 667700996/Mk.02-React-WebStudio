/**
 * # Lists
 *
 * Every method here works on anything that has places and a length, as the language wants it, so each speaks to the object only through its
 * properties. Where that is a plain list, reading a place is as quick as it can be anyway. Holes are passed over by the older methods and
 * read as undefined by the newer ones.
 */

import { isSame, nameOf, toLength, toNumber, toPlace, toText, toWhole } from '../convert.ts';
import { method, type Machine, type Method } from '../frame.ts';
import { revoked } from './proxies.ts';
import { HIDDEN, HOLE, isCallable, isConstructor, isList, List, Obj, type Value } from '../values.ts';

/** Longer lists than this are refused, as by every engine. */
const LONGEST = 2 ** 32 - 1;

export function addLists(machine: Machine) {
  const { realm } = machine;
  const lengthOf = (from: Obj) => (from instanceof List ? from.items.length : toLength(machine, from.get(machine, 'length')));
  const write = (to: Obj, key: number | string, value: Value) => {
    if (!to.set(machine, key, value)) machine.fail('TypeError', `Cannot assign to read only property '${key}' of object '${nameOf(to)}'`);
  };
  const remove = (from: Obj, key: number) => {
    if (!from.delete(key)) machine.fail('TypeError', `Cannot delete property '${key}' of ${nameOf(from)}`);
  };
  const turnOf = (turn: Value) => (isCallable(turn) ? turn : machine.fail('TypeError', `${nameOf(turn)} is not a function`));

  const list = machine.offer('Array', 1, realm.list, (_, __, args, target) => {
    const made = machine.list();
    if (target) made.proto = machine.lineOf(target, realm.list);
    if (args.length !== 1 || typeof args[0] !== 'number') made.items = args;
    else made.resize(args[0]);
    return made;
  });
  const madeBy = (maker: Value, args: Value[]): Obj => (isConstructor(maker) && maker !== list ? machine.construct(maker, args) : machine.list());
  /** A new list of the kind that the class of another one asks for, which hears how long it will be. */
  function like(from: Obj, length = 0): Obj {
    if (!(from instanceof List)) return machine.list();
    let maker = from.get(machine, 'constructor');
    if (maker instanceof Obj) maker = maker.get(machine, Symbol.species);
    return maker === undefined || maker === null ? machine.list() : madeBy(maker, [length]);
  }
  /** Puts something into a list that was just made, whatever there is to be inherited. */
  const give = (to: Obj, at: number, value: Value) => {
    if (to instanceof List && to.items.length === at) to.items.push(value);
    else if (!to.define(at, { value, flags: 7, has: 7 })) machine.fail('TypeError', `Cannot define property ${at}, object is not extensible`);
  };
  list.put(Symbol.species, machine.accessor(machine.native('get [Symbol.species]', 0, (_, self) => self)), 12);

  machine.equip(list, {
    isArray: [1, (_, __, [value]) => {
      // A proxy of a list counts as one, but not when it has been revoked.
      if (isList(value) && revoked.has(value)) machine.fail('TypeError', 'Cannot perform \'IsArray\' on a proxy that has been revoked');
      return isList(value);
    }],
    of: [0, (_, self, args) => {
      const made = madeBy(self, [args.length]);
      args.forEach((value, i) => give(made, i, value));
      write(made, 'length', args.length);
      return made;
    }],
    from: [1, (_, self, [source, turn, on]) => {
      const change = turn === undefined ? null : turnOf(turn);
      const put = (to: Obj, value: Value, i: number) => give(to, i, change ? machine.call(change, on, [value, i]) : value);
      const from = machine.objectOf(source);
      const walk = from.get(machine, Symbol.iterator);
      let count = 0;
      if (walk !== undefined && walk !== null) {
        const made = madeBy(self, []);
        machine.each(source, (value) => put(made, value, count++));
        write(made, 'length', count);
        return made;
      }
      const length = lengthOf(from);
      const made = madeBy(self, [length]);
      for (; count < length; count++) put(made, from.get(machine, count), count);
      write(made, 'length', length);
      return made;
    }],
  });

  /** Goes through all places and hands each to a function of the program. `visit` gets what it says, and ends the walk with true. */
  function through(self: Value, [given, on]: Value[], visit: (answer: Value, value: Value, i: number) => boolean | void, skips = true, isBackwards = false): Obj {
    const from = machine.objectOf(self);
    const length = lengthOf(from);
    const turn = turnOf(given);
    for (let step = 0; step < length; step++) {
      const i = isBackwards ? length - 1 - step : step;
      if (skips && !from.has(machine, i)) continue;
      const value = from.get(machine, i);
      if (visit(machine.call(turn, on, [value, i, from]), value, i)) break;
    }
    return from;
  }
  const finder = (isBackwards: boolean, wantsPlace: boolean): Method => [1, (_, self, args) => {
    let found: Value = wantsPlace ? -1 : undefined;
    through(self, args, (answer, value, i) => {
      if (answer) found = wantsPlace ? i : value;
      return Boolean(answer);
    }, false, isBackwards);
    return found;
  }];
  const folder = (isBackwards: boolean): Method => [1, (_, self, args) => {
    const from = machine.objectOf(self);
    const length = lengthOf(from);
    const turn = turnOf(args[0]);
    let [sum, isEmpty] = [args[1], args.length < 2];
    for (let step = 0; step < length; step++) {
      const i = isBackwards ? length - 1 - step : step;
      if (!from.has(machine, i)) continue;
      const value = from.get(machine, i);
      sum = isEmpty ? value : machine.call(turn, undefined, [sum, value, i, from]);
      isEmpty = false;
    }
    return isEmpty ? machine.fail('TypeError', 'Reduce of empty array with no initial value') : sum;
  }];

  /** In order of what the program says, or of their texts. Undefined comes last, and it is never asked about. */
  function sorted(values: Value[], turn: Value): Value[] {
    if (turn !== undefined && !isCallable(turn)) machine.fail('TypeError', 'The comparison function must be either a function or undefined');
    const known = values.filter((value) => value !== undefined);
    const rest = new Array<Value>(values.length - known.length).fill(undefined);
    if (turn !== undefined) return [...known.sort((a, b) => toNumber(machine, machine.call(turn, undefined, [a, b]))), ...rest];
    const texts = known.map((value) => ({ value, text: toText(machine, value) }));
    return [...texts.sort((a, b) => (a.text < b.text ? -1 : a.text > b.text ? 1 : 0)).map(({ value }) => value), ...rest];
  }

  /** Takes `count` away at a place, and puts others there. */
  function splice(from: Obj, at: number, count: number, others: Value[]) {
    const length = lengthOf(from);
    if (from instanceof List && from.isLoose && from.isOpen && from.shape.names.length === 0) {
      // So many arguments at once would not go through a call of the machine below.
      from.items = [...from.items.slice(0, at), ...others, ...from.items.slice(at + count)];
      return;
    }
    const shift = others.length - count;
    const move = (i: number) => {
      if (from.has(machine, i)) write(from, i + shift, from.get(machine, i));
      else remove(from, i + shift);
    };
    if (shift < 0) {
      for (let i = at + count; i < length; i++) move(i);
      for (let i = length - 1; i >= length + shift; i--) remove(from, i);
    } else if (shift > 0) for (let i = length - 1; i >= at + count; i--) move(i);
    others.forEach((value, i) => write(from, at + i, value));
    write(from, 'length', length + shift);
  }
  const all = (from: Obj) => Array.from({ length: lengthOf(from) }, (_, i) => from.get(machine, i));
  const spreads = (value: Value): value is Obj => {
    if (!(value instanceof Obj)) return false;
    const word = value.get(machine, Symbol.isConcatSpreadable);
    return word === undefined ? isList(value) : Boolean(word);
  };
  /** Lists that are being joined at this moment, so that one inside itself comes to an end. */
  const joining = new Set<Obj>();
  function join(from: Obj, between: string, wordOf = (value: Value) => toText(machine, value)): string {
    if (joining.has(from)) return '';
    joining.add(from);
    try {
      return all(from).map((value) => (value === undefined || value === null ? '' : wordOf(value))).join(between);
    } finally {
      joining.delete(from);
    }
  }
  function flatten(to: Obj, value: Value, deep: number, at: number): number {
    if (deep < 0 || !isList(value)) {
      give(to, at, value);
      return at + 1;
    }
    for (let i = 0; i < lengthOf(value); i++) if (value.has(machine, i)) at = flatten(to, value.get(machine, i), deep - 1, at);
    return at;
  }

  machine.equip(realm.list, {
    at: [1, (_, self, [place]) => {
      const from = machine.objectOf(self);
      const i = toWhole(machine, place);
      return i < 0 ? (lengthOf(from) + i < 0 ? undefined : from.get(machine, lengthOf(from) + i)) : i < lengthOf(from) ? from.get(machine, i) : undefined;
    }],
    push: [1, (_, self, args) => {
      const to = machine.objectOf(self);
      if (to instanceof List && to.isLoose && to.isOpen) {
        for (const value of args) to.items.push(value);
        return to.items.length;
      }
      let length = lengthOf(to);
      for (const value of args) write(to, length++, value);
      write(to, 'length', length);
      return length;
    }],
    pop: [0, (_, self) => {
      const from = machine.objectOf(self);
      const length = lengthOf(from);
      if (!length) {
        write(from, 'length', 0);
        return undefined;
      }
      const last = from.get(machine, length - 1);
      remove(from, length - 1);
      write(from, 'length', length - 1);
      return last;
    }],
    shift: [0, (_, self) => {
      const from = machine.objectOf(self);
      if (!lengthOf(from)) {
        write(from, 'length', 0);
        return undefined;
      }
      const first = from.get(machine, 0);
      splice(from, 0, 1, []);
      return first;
    }],
    unshift: [1, (_, self, args) => {
      const to = machine.objectOf(self);
      splice(to, 0, 0, args);
      return lengthOf(to);
    }],
    splice: [2, (_, self, args) => {
      const from = machine.objectOf(self);
      const length = lengthOf(from);
      const at = toPlace(machine, args[0], length);
      const count = args.length === 0 ? 0 : args.length === 1 ? length - at : Math.min(Math.max(toWhole(machine, args[1]), 0), length - at);
      const taken = like(from, count);
      for (let i = 0; i < count; i++) if (from.has(machine, at + i)) give(taken, i, from.get(machine, at + i));
      write(taken, 'length', count);
      splice(from, at, count, args.slice(2));
      return taken;
    }],
    slice: [2, (_, self, [first, last]) => {
      const from = machine.objectOf(self);
      const length = lengthOf(from);
      const [begin, end] = [toPlace(machine, first, length), toPlace(machine, last, length, length)];
      const made = like(from, Math.max(0, end - begin));
      for (let i = begin; i < end; i++) if (from.has(machine, i)) give(made, i - begin, from.get(machine, i));
      write(made, 'length', Math.max(0, end - begin));
      return made;
    }],
    concat: [1, (_, self, args) => {
      const first = machine.objectOf(self);
      const made = like(first);
      let at = 0;
      for (const each of [first, ...args]) {
        if (!spreads(each)) {
          give(made, at++, each);
          continue;
        }
        const length = lengthOf(each);
        for (let i = 0; i < length; i++, at++) if (each.has(machine, i)) give(made, at, each.get(machine, i));
      }
      write(made, 'length', at);
      return made;
    }],
    join: [1, (_, self, [between]) => join(machine.objectOf(self), between === undefined ? ',' : toText(machine, between))],
    toString: method(0, (_, self) => {
      const turn = machine.objectOf(self).get(machine, 'join');
      return isCallable(turn) ? machine.call(turn, self, []) : machine.call(realm.object.get(machine, 'toString'), self, []);
    }),
    toLocaleString: method(0, (_, self, args) => join(machine.objectOf(self), ',', (value) => toText(machine, machine.call(machine.objectOf(value).get(machine, 'toLocaleString'), value, args)))),
    reverse: [0, (_, self) => {
      const from = machine.objectOf(self);
      const length = lengthOf(from);
      const put = (i: number, has: boolean, value: Value) => (has ? write(from, i, value) : remove(from, i));
      for (let low = 0, high = length - 1; low < high; low++, high--) {
        const [a, b] = [low, high].map((i) => ({ has: from.has(machine, i), value: from.get(machine, i) }));
        put(low, b.has, b.value);
        put(high, a.has, a.value);
      }
      return from;
    }],
    sort: [1, (_, self, [turn]) => {
      const from = machine.objectOf(self);
      const length = lengthOf(from);
      const there: Value[] = [];
      for (let i = 0; i < length; i++) if (from.has(machine, i)) there.push(from.get(machine, i));
      sorted(there, turn).forEach((value, i) => write(from, i, value));
      for (let i = there.length; i < length; i++) remove(from, i);
      return from;
    }],
    fill: [1, (_, self, [value, first, last]) => {
      const to = machine.objectOf(self);
      const length = lengthOf(to);
      const end = toPlace(machine, last, length, length);
      for (let i = toPlace(machine, first, length); i < end; i++) write(to, i, value);
      return to;
    }],
    copyWithin: [2, (_, self, [target, first, last]) => {
      const to = machine.objectOf(self);
      const length = lengthOf(to);
      const [at, begin] = [toPlace(machine, target, length), toPlace(machine, first, length)];
      const count = Math.min(toPlace(machine, last, length, length) - begin, length - at);
      const taken = Array.from({ length: Math.max(0, count) }, (_, i) => (to.has(machine, begin + i) ? to.get(machine, begin + i) : HOLE));
      taken.forEach((value, i) => (value === HOLE ? remove(to, at + i) : write(to, at + i, value)));
      return to;
    }],
    indexOf: [1, (_, self, [value, first]) => {
      const from = machine.objectOf(self);
      const length = lengthOf(from);
      for (let i = toPlace(machine, first, length); i < length; i++) if (from.get(machine, i) === value && from.has(machine, i)) return i;
      return -1;
    }],
    lastIndexOf: [1, (_, self, args) => {
      const from = machine.objectOf(self);
      const length = lengthOf(from);
      const last = args.length > 1 ? toWhole(machine, args[1]) : length - 1;
      for (let i = last < 0 ? length + last : Math.min(last, length - 1); i >= 0; i--) if (from.get(machine, i) === args[0] && from.has(machine, i)) return i;
      return -1;
    }],
    includes: [1, (_, self, [value, first]) => {
      const from = machine.objectOf(self);
      const length = lengthOf(from);
      for (let i = toPlace(machine, first, length); i < length; i++) if (isSame(from.get(machine, i), value)) return true;
      return false;
    }],
    forEach: [1, (_, self, args) => {
      through(self, args, () => {});
      return undefined;
    }],
    map: [1, (_, self, args) => {
      const from = machine.objectOf(self);
      const length = lengthOf(from);
      const made = like(from, length);
      through(from, args, (answer, __, i) => give(made, i, answer));
      if (lengthOf(made) < length) write(made, 'length', length);
      return made;
    }],
    filter: [1, (_, self, args) => {
      const made = like(machine.objectOf(self));
      let count = 0;
      through(self, args, (answer, value) => {
        if (answer) give(made, count++, value);
      });
      return made;
    }],
    some: [1, (_, self, args) => {
      let is = false;
      through(self, args, (answer) => (is = Boolean(answer)));
      return is;
    }],
    every: [1, (_, self, args) => {
      let is = true;
      through(self, args, (answer) => !(is = Boolean(answer)));
      return is;
    }],
    find: finder(false, false),
    findIndex: finder(false, true),
    findLast: finder(true, false),
    findLastIndex: finder(true, true),
    reduce: folder(false),
    reduceRight: folder(true),
    flat: [0, (_, self, [deep]) => {
      const from = machine.objectOf(self);
      const made = like(from);
      const most = deep === undefined ? 1 : toWhole(machine, deep);
      let at = 0;
      for (let i = 0; i < lengthOf(from); i++) if (from.has(machine, i)) at = flatten(made, from.get(machine, i), most - 1, at);
      return made;
    }],
    flatMap: [1, (_, self, args) => {
      const made = like(machine.objectOf(self));
      let at = 0;
      through(self, args, (answer) => void (at = flatten(made, answer, 0, at)));
      return made;
    }],
    with: [2, (_, self, [place, value]) => {
      const items = all(machine.objectOf(self));
      const i = toWhole(machine, place);
      if (i >= items.length || i < -items.length) return machine.fail('RangeError', `Invalid index : ${i}`);
      return machine.list(items.with(i, value));
    }],
    toReversed: [0, (_, self) => machine.list(all(machine.objectOf(self)).reverse())],
    toSorted: [1, (_, self, [turn]) => machine.list(sorted(all(machine.objectOf(self)), turn))],
    toSpliced: [2, (_, self, args) => {
      const items = all(machine.objectOf(self));
      const at = toPlace(machine, args[0], items.length);
      const count = args.length === 0 ? 0 : args.length === 1 ? items.length - at : Math.min(Math.max(toWhole(machine, args[1]), 0), items.length - at);
      if (items.length - count + args.length > LONGEST) return machine.fail('RangeError', 'Invalid array length');
      return machine.list([...items.slice(0, at), ...args.slice(2), ...items.slice(at + count)]);
    }],
  });
  const hidden = new Obj(null);
  for (const name of ['at', 'copyWithin', 'entries', 'fill', 'find', 'findIndex', 'findLast', 'findLastIndex', 'flat', 'flatMap', 'includes', 'keys', 'toReversed', 'toSorted', 'toSpliced', 'values']) hidden.put(name, true);
  realm.list.put(Symbol.unscopables, hidden, HIDDEN & 4);
}
