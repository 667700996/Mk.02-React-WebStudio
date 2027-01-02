/** Object, Function, Boolean, Symbol, Reflect and the errors: what every program takes for granted. */

import { nameOf, toKey, toLength, toObject, toText } from '../convert.ts';
import { method, type ErrorKind, type Machine } from '../frame.ts';
import {
  Accessor, ACCESSOR, CONFIGURABLE, ENUMERABLE, Func, HIDDEN, isCallable, Native, Obj, WRITABLE, type Key, type Property, type Value,
  type NativeBody,
} from '../values.ts';

/** A name as the program sees it: what is kept as a number here is a text there. */
const shown = (key: Key): Value => (typeof key === 'number' ? String(key) : key);

function describe(machine: Machine, { value, flags }: Property): Obj {
  const made = machine.object();
  if (value instanceof Accessor) {
    made.put('get', value.get);
    made.put('set', value.set);
  } else {
    made.put('value', value);
    made.put('writable', (flags & WRITABLE) !== 0);
  }
  made.put('enumerable', (flags & ENUMERABLE) !== 0);
  made.put('configurable', (flags & CONFIGURABLE) !== 0);
  return made;
}

/** The other way round: what a program says about a property. `has` are the things that it mentions. */
function understood(machine: Machine, from: Value): Partial<Property> & { has: number } {
  if (!(from instanceof Obj)) return machine.fail('TypeError', `Property description must be an object: ${nameOf(from)}`);
  let [flags, has] = [0, 0];
  for (const [name, flag] of [['writable', WRITABLE], ['enumerable', ENUMERABLE], ['configurable', CONFIGURABLE]] as const) {
    if (!from.has(machine, name)) continue;
    has |= flag;
    if (from.get(machine, name)) flags |= flag;
  }
  const [get, set] = ['get', 'set'].map((name) => (from.has(machine, name) ? { turn: from.get(machine, name) } : null));
  if (!get && !set) return from.has(machine, 'value') ? { flags, has: has | ACCESSOR, value: from.get(machine, 'value') } : { flags, has };
  if (has & WRITABLE || from.has(machine, 'value')) machine.fail('TypeError', 'Invalid property descriptor. Cannot both specify accessors and a value or writable attribute');
  for (const each of [get, set]) {
    if (each && each.turn !== undefined && !isCallable(each.turn)) machine.fail('TypeError', `Getter must be a function: ${nameOf(each.turn)}`);
  }
  return { flags: flags | ACCESSOR, has: has | ACCESSOR, value: new Accessor(get?.turn as Obj | undefined, set?.turn as Obj | undefined) };
}

function define(machine: Machine, target: Obj, key: Key, from: Value) {
  if (!target.define(key, understood(machine, from))) machine.fail('TypeError', `Cannot define property: ${String(key)}`);
}

const visible = (target: Obj) => target.keys().filter((key) => typeof key !== 'symbol' && (target.own(key)?.flags ?? 0) & ENUMERABLE);

/** Makes every property of an object as loose as `keep` allows, and lets no other come. */
function fasten(machine: Machine, target: Obj, keep: number) {
  if (!target.close()) machine.fail('TypeError', 'Cannot prevent extensions');
  for (const key of target.keys()) {
    const { flags } = target.own(key) ?? { flags: 0 };
    const isDone = target.define(key, { flags: flags & (flags & ACCESSOR ? keep | WRITABLE : keep), has: (flags & ACCESSOR ? 0 : WRITABLE) | CONFIGURABLE });
    if (!isDone) machine.fail('TypeError', `Cannot redefine property: ${String(key)}`);
  }
}
const isFast = (target: Obj, free: number) =>
  !target.isOpen && target.keys().every((key) => {
    const flags = target.own(key)?.flags ?? 0;
    return !(flags & (flags & ACCESSOR ? free & ~WRITABLE : free));
  });

/** The symbols that are given out by name. All who ask for the same name get the same one. */
const shared = new Map<string, symbol>();
const nameFor = (symbol: Value) => [...shared].find(([, each]) => each === symbol)?.[0];
/** Whether it is one of its kind, so that something can be kept for as long as it is there. */
export const isUnique = (value: Value) => value instanceof Obj || (typeof value === 'symbol' && nameFor(value) === undefined);

export function addObjects(machine: Machine) {
  const { realm, globals } = machine;
  const given = (value: Value) => toObject(machine, value);

  const object = machine.offer('Object', 1, realm.object, (_, __, [value], target) => {
    if (target && target !== object) return new Obj(machine.lineOf(target, realm.object));
    return value === undefined || value === null ? machine.object() : given(value);
  }, {
    keys: [1, (_, __, [value]) => {
      const from = given(value);
      return machine.list(visible(from).map(shown));
    }],
    values: [1, (_, __, [value]) => {
      const from = given(value);
      return machine.list(visible(from).map((key) => from.get(machine, key)));
    }],
    entries: [1, (_, __, [value]) => {
      const from = given(value);
      return machine.list(visible(from).map((key) => machine.list([shown(key), from.get(machine, key)])));
    }],
    fromEntries: [1, (_, __, [entries]) => {
      const made = machine.object();
      machine.each(entries, (entry) => {
        if (!(entry instanceof Obj)) return machine.fail('TypeError', `Iterator value ${nameOf(entry)} is not an entry object`);
        made.put(toKey(machine, entry.get(machine, 0)), entry.get(machine, 1));
      });
      return made;
    }],
    assign: [2, (_, __, [target, ...sources]) => {
      const to = given(target);
      for (const source of sources) {
        if (source === undefined || source === null) continue;
        const from = given(source);
        for (const key of from.keys()) {
          if (!((from.own(key)?.flags ?? 0) & ENUMERABLE)) continue;
          if (!to.set(machine, key, from.get(machine, key))) machine.fail('TypeError', `Cannot assign to read only property '${String(key)}' of object '${nameOf(to)}'`);
        }
      }
      return to;
    }],
    create: [2, (_, __, [line, properties]) => {
      if (line !== null && !(line instanceof Obj)) return machine.fail('TypeError', `Object prototype may only be an Object or null: ${nameOf(line)}`);
      const made = new Obj(line);
      if (properties !== undefined) defineAll(made, properties);
      return made;
    }],
    getPrototypeOf: [1, (_, __, [value]) => given(value).proto],
    setPrototypeOf: [2, (_, __, [value, line]) => {
      if (value instanceof Obj) setLine(value, line);
      return value;
    }],
    defineProperty: [3, (_, __, [target, key, how]) => {
      if (!(target instanceof Obj)) return machine.fail('TypeError', 'Object.defineProperty called on non-object');
      define(machine, target, toKey(machine, key), how);
      return target;
    }],
    defineProperties: [2, (_, __, [target, properties]) => {
      if (!(target instanceof Obj)) return machine.fail('TypeError', 'Object.defineProperties called on non-object');
      defineAll(target, properties);
      return target;
    }],
    getOwnPropertyDescriptor: [2, (_, __, [value, key]) => {
      const found = given(value).own(toKey(machine, key));
      return found ? describe(machine, found) : undefined;
    }],
    getOwnPropertyDescriptors: [1, (_, __, [value]) => {
      const from = given(value);
      const made = machine.object();
      for (const key of from.keys()) {
        const found = from.own(key);
        if (found) made.put(key, describe(machine, found));
      }
      return made;
    }],
    getOwnPropertyNames: [1, (_, __, [value]) => machine.list(given(value).keys().filter((key) => typeof key !== 'symbol').map(shown))],
    getOwnPropertySymbols: [1, (_, __, [value]) => machine.list(given(value).keys().filter((key) => typeof key === 'symbol'))],
    hasOwn: [2, (_, __, [value, key]) => given(value).own(toKey(machine, key)) !== null],
    is: [2, (_, __, [a, b]) => Object.is(a, b)],
    freeze: [1, (_, __, [value]) => {
      if (value instanceof Obj) fasten(machine, value, ENUMERABLE);
      return value;
    }],
    seal: [1, (_, __, [value]) => {
      if (value instanceof Obj) fasten(machine, value, ENUMERABLE | WRITABLE);
      return value;
    }],
    preventExtensions: [1, (_, __, [value]) => {
      if (value instanceof Obj && !value.close()) machine.fail('TypeError', 'Cannot prevent extensions');
      return value;
    }],
    isFrozen: [1, (_, __, [value]) => !(value instanceof Obj) || isFast(value, WRITABLE | CONFIGURABLE)],
    isSealed: [1, (_, __, [value]) => !(value instanceof Obj) || isFast(value, CONFIGURABLE)],
    isExtensible: [1, (_, __, [value]) => value instanceof Obj && value.isOpen],
    groupBy: [2, (_, __, [items, turn]) => {
      const groups = new Map<Key, Value[]>();
      let i = 0;
      machine.each(items, (item) => {
        const key = toKey(machine, machine.call(turn, undefined, [item, i++]));
        const group = groups.get(key);
        if (group) group.push(item);
        else groups.set(key, [item]);
      });
      const made = new Obj(null);
      for (const [key, group] of groups) made.put(key, machine.list(group));
      return made;
    }],
  });

  function defineAll(target: Obj, properties: Value) {
    const from = given(properties);
    for (const key of from.keys()) if (from.own(key)!.flags & ENUMERABLE) define(machine, target, key, from.get(machine, key));
  }
  function setLine(target: Obj, line: Value) {
    if (line !== null && !(line instanceof Obj)) return machine.fail('TypeError', `Object prototype may only be an Object or null: ${nameOf(line)}`);
    if (!target.follow(line)) machine.fail('TypeError', 'Cannot set this prototype');
  }

  machine.equip(realm.object, {
    hasOwnProperty: method(1, (_, self, [key]) => given(self).own(toKey(machine, key)) !== null),
    isPrototypeOf: method(1, (_, self, [value]) => {
      for (let at = value instanceof Obj ? value.proto : null; at; at = at.proto) if (at === self) return true;
      return false;
    }),
    propertyIsEnumerable: method(1, (_, self, [key]) => ((given(self).own(toKey(machine, key))?.flags ?? 0) & ENUMERABLE) !== 0),
    valueOf: method(0, (_, self) => given(self)),
    toLocaleString: method(0, (_, self) => machine.call(given(self).get(machine, 'toString'), self, [])),
    toString: method(0, (_, self) => {
      if (self === undefined || self === null) return `[object ${self === null ? 'Null' : 'Undefined'}]`;
      const from = given(self);
      const tag = from.get(machine, Symbol.toStringTag);
      if (typeof tag === 'string') return `[object ${tag}]`;
      const known = ['Array', 'Function', 'Error', 'Date', 'RegExp', 'Arguments'].includes(from.kind);
      const simple = ['boolean', 'number', 'string'].includes(from.kind);
      return `[object ${known ? from.kind : simple ? from.kind[0].toUpperCase() + from.kind.slice(1) : 'Object'}]`;
    }),
  });
  realm.object.put('__proto__', machine.accessor(
    machine.native('get __proto__', 0, (_, self) => given(self).proto),
    machine.native('set __proto__', 1, (_, self, [line]) => {
      if (self instanceof Obj && (line === null || line instanceof Obj)) setLine(self, line);
      return undefined;
    }),
  ), CONFIGURABLE | ACCESSOR);

  // Written out as the text of a function, which then is a program like any other.
  const written = (head: string): NativeBody => (_, __, args) => {
    const texts = args.map((each) => toText(machine, each));
    const body = texts.pop() ?? '';
    return machine.evaluate(`export default (${head} anonymous(${texts.join(',')}\n) {\n${body}\n})`);
  };
  const maker = machine.offer('Function', 1, realm.function, written('function'));
  // The other kinds of functions have classes as well, but those have to be asked for through one of their functions.
  for (const [name, head, handles] of [
    ['AsyncFunction', 'async function', null], ['GeneratorFunction', 'function*', realm.generator], ['AsyncGeneratorFunction', 'async function*', realm.asyncGenerator],
  ] as const) {
    const behind = (realm[name] = new Obj(realm.function));
    const own = machine.native(name, 1, written(head), true);
    own.proto = maker;
    own.put('prototype', behind, 0);
    behind.put('constructor', own, CONFIGURABLE);
    behind.put(Symbol.toStringTag, name, CONFIGURABLE);
    if (!handles) continue;
    behind.put('prototype', handles, CONFIGURABLE);
    handles.put('constructor', behind, CONFIGURABLE);
  }
  const callable = (value: Value, what: string) => (isCallable(value) ? value : machine.fail('TypeError', `Function.prototype.${what} was called on ${nameOf(value)}, which is not a function`));
  const listed = (value: Value): Value[] => {
    if (value === undefined || value === null) return [];
    if (!(value instanceof Obj)) return machine.fail('TypeError', 'CreateListFromArrayLike called on non-object');
    return Array.from({ length: toLength(machine, value.get(machine, 'length')) }, (_, i) => value.get(machine, i));
  };
  machine.equip(realm.function, {
    call: [1, (_, self, [on, ...args]) => machine.call(callable(self, 'call'), on, args)],
    apply: [2, (_, self, [on, args]) => machine.call(callable(self, 'apply'), on, listed(args))],
    bind: [1, (_, self, [on, ...first]) => {
      const turn = callable(self, 'bind');
      const length = turn.own('length')?.value;
      const bound = machine.native(`bound ${String(turn.get(machine, 'name') ?? '')}`, Math.max(0, (typeof length === 'number' ? length : 0) - first.length), (__, ___, args, target) =>
        (target ? machine.construct(turn, [...first, ...args], target === bound ? turn : target) : machine.call(turn, on, [...first, ...args])), turn instanceof Func ? turn.code.makes : turn.isClass);
      bound.inner = turn;
      return bound;
    }],
    toString: method(0, (_, self) => {
      const turn = callable(self, 'toString');
      if (turn instanceof Func) return turn.code.file.source.slice(turn.code.span.at, turn.code.span.end);
      return `function ${String(turn.get(machine, 'name') ?? '')}() { [native code] }`;
    }),
  });
  realm.function.put(Symbol.hasInstance, machine.native('[Symbol.hasInstance]', 1, (_, self, [value]) => {
    const maker = self instanceof Native && self.inner instanceof Obj ? self.inner : self;
    return isCallable(maker) && machine.isMadeBy(value, maker);
  }), 0);

  realm.boolean = new Obj(realm.object, 'boolean');
  realm.boolean.inner = false;
  const truth = (self: Value) => (typeof self === 'boolean' ? self : self instanceof Obj && self.kind === 'boolean' ? (self.inner as boolean)
    : machine.fail('TypeError', 'Boolean.prototype.valueOf requires that \'this\' be a Boolean'));
  machine.offer('Boolean', 1, realm.boolean, (_, __, [value], target) => {
    if (!target) return Boolean(value);
    const box = machine.wrap(Boolean(value));
    box.proto = machine.lineOf(target, realm.boolean);
    return box;
  });
  machine.equip(realm.boolean, { toString: method(0, (_, self) => String(truth(self))), valueOf: method(0, (_, self) => truth(self)) });

  addSymbols(machine);
  addErrors(machine);
  addReflect(machine, { define: (target, key, how) => target.define(key, understood(machine, how)), listed });
  for (const [name, value] of [['undefined', undefined], ['NaN', NaN], ['Infinity', Infinity]] as const) globals.put(name, value, 0);
  globals.put('globalThis', globals, HIDDEN);
}

function addSymbols(machine: Machine) {
  const { realm } = machine;
  realm.symbol = new Obj(realm.object);
  const made = machine.offer('Symbol', 0, realm.symbol, (_, __, [about], target) => (target
    ? machine.fail('TypeError', 'Symbol is not a constructor') : Symbol(about === undefined ? undefined : toText(machine, about))), {
    for: [1, (_, __, [name]) => {
      const key = toText(machine, name);
      if (!shared.has(key)) shared.set(key, Symbol(key));
      return shared.get(key);
    }],
    keyFor: [1, (_, __, [symbol]) => nameFor(symbol)],
  });
  for (const name of ['iterator', 'asyncIterator', 'hasInstance', 'toPrimitive', 'toStringTag', 'species', 'isConcatSpreadable', 'match', 'matchAll', 'replace', 'search', 'split', 'unscopables'] as const) {
    made.put(name, Symbol[name], 0);
  }
  const symbol = (self: Value): symbol => (typeof self === 'symbol' ? self : self instanceof Obj && self.kind === 'symbol' ? (self.inner as symbol)
    : machine.fail('TypeError', `${nameOf(self)} is not a symbol`));
  machine.equip(realm.symbol, { toString: method(0, (_, self) => symbol(self).toString()), valueOf: method(0, (_, self) => symbol(self)) });
  realm.symbol.put('description', machine.accessor(machine.native('get description', 0, (_, self) => symbol(self).description)), CONFIGURABLE | ACCESSOR);
  realm.symbol.put(Symbol.toPrimitive, machine.native('[Symbol.toPrimitive]', 1, (_, self) => symbol(self)), CONFIGURABLE);
  realm.symbol.put(Symbol.toStringTag, 'Symbol', CONFIGURABLE);
}

function addErrors(machine: Machine) {
  const { realm, globals } = machine;
  const kinds: ErrorKind[] = ['Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'EvalError', 'URIError'];
  const offer = (name: string, extra?: (error: Obj, args: Value[]) => Value[]) => {
    const behind = (realm[name] = new Obj(name === 'Error' ? realm.object : realm.Error));
    const made = machine.offer(name, 1, behind, (_, __, args, target) => {
      const error = new Obj(machine.lineOf(target, behind), 'Error');
      error.inner = machine.trace();
      const [message, options] = extra ? extra(error, args) : args;
      if (message !== undefined) error.put('message', toText(machine, message), HIDDEN);
      if (options instanceof Obj && options.has(machine, 'cause')) error.put('cause', options.get(machine, 'cause'), HIDDEN);
      return error;
    });
    if (name !== 'Error') made.proto = globals.get(machine, 'Error') as Obj;
    behind.put('name', name, HIDDEN);
    behind.put('message', '', HIDDEN);
  };
  kinds.forEach((kind) => offer(kind));
  offer('AggregateError', (error, [errors, ...rest]) => {
    const list: Value[] = [];
    machine.each(errors, (each) => void list.push(each));
    error.put('errors', machine.list(list), HIDDEN);
    return rest;
  });
  const titled = (self: Value) => {
    const error = toObject(machine, self);
    const [name, message] = (['name', 'message'] as const).map((key) => error.get(machine, key));
    const [title, text] = [name === undefined ? 'Error' : toText(machine, name), message === undefined ? '' : toText(machine, message)];
    return title && text ? `${title}: ${text}` : title || text;
  };
  machine.equip(realm.Error, { toString: method(0, (_, self) => titled(self)) });
  // Where it was made, as a text that a person can read.
  realm.Error.put('stack', machine.accessor(machine.native('get stack', 0, (_, self) => {
    if (!(self instanceof Obj) || !Array.isArray(self.inner)) return undefined;
    return [titled(self), ...(self.inner as ReturnType<Machine['trace']>).map(({ name, path, at }) => `    at ${name} (${path}:${at})`)].join('\n');
  })), CONFIGURABLE | ACCESSOR);
}

type Ways = { define: (target: Obj, key: Key, how: Value) => boolean; listed: (value: Value) => Value[] };
function addReflect(machine: Machine, { define: lay, listed }: Ways) {
  const reflect = machine.object();
  const target = (value: Value) => (value instanceof Obj ? value : machine.fail('TypeError', 'Reflect was called on non-object'));
  machine.equip(reflect, {
    apply: [3, (_, __, [turn, self, args]) => machine.call(turn, self, listed(args))],
    construct: [2, (_, __, [maker, args, as]) => machine.construct(maker, listed(args), (as ?? maker) as Obj)],
    defineProperty: [3, (_, __, [value, key, how]) => lay(target(value), toKey(machine, key), how)],
    deleteProperty: [2, (_, __, [value, key]) => target(value).delete(toKey(machine, key))],
    get: [2, (_, __, [value, key, self]) => target(value).get(machine, toKey(machine, key), self ?? value)],
    set: [3, (_, __, [value, key, next, self]) => target(value).set(machine, toKey(machine, key), next, self ?? value)],
    has: [2, (_, __, [value, key]) => target(value).has(machine, toKey(machine, key))],
    ownKeys: [1, (_, __, [value]) => machine.list(target(value).keys().map(shown))],
    getPrototypeOf: [1, (_, __, [value]) => target(value).proto],
    setPrototypeOf: [2, (_, __, [value, line]) => target(value).follow(line as Obj | null)],
    isExtensible: [1, (_, __, [value]) => target(value).isOpen],
    preventExtensions: [1, (_, __, [value]) => target(value).close()],
    getOwnPropertyDescriptor: [2, (_, __, [value, key]) => {
      const found = target(value).own(toKey(machine, key));
      return found ? describe(machine, found) : undefined;
    }],
  });
  reflect.put(Symbol.toStringTag, 'Reflect', CONFIGURABLE);
  machine.globals.put('Reflect', reflect, HIDDEN);
}
