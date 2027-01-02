/**
 * # Map and Set
 *
 * Both are kept in a map of the machine below, which tells two objects of a program apart as well as anybody. Who goes through one while it
 * is changed meets what is added and misses what is taken out, and that is true of the map below as well.
 */

import { nameOf, toLength, toNumber } from '../convert.ts';
import type { Machine, Method } from '../frame.ts';
import { ACCESSOR, CONFIGURABLE, HIDDEN, isCallable, Obj, type Value } from '../values.ts';
import { isUnique } from './objects.ts';
import { offerWalk } from './waiting.ts';

type Held = Map<Value, Value>;

export function addCollections(machine: Machine) {
  const { realm } = machine;
  const call = (on: Value, name: string, args: Value[]) => machine.call(machine.objectOf(on).get(machine, name), on, args);

  /** One of the four classes. `fill`: what is done with each thing that the constructor was given. */
  function offer(title: 'Map' | 'Set' | 'WeakMap' | 'WeakSet', fill: (made: Obj, entry: Value) => void) {
    const behind = (realm[title] = new Obj(realm.object));
    const maker = machine.offer(title, 0, behind, (_, __, [entries], target) => {
      if (!target) return machine.fail('TypeError', `Constructor ${title} requires 'new'`);
      const made = new Obj(machine.lineOf(target, behind), title);
      made.inner = new Map() as Held;
      if (entries !== undefined && entries !== null) machine.each(entries, (entry) => fill(made, entry));
      return made;
    });
    behind.put(Symbol.toStringTag, title, CONFIGURABLE);
    /** What is kept in the object that a method was called on. */
    const held = (self: Value): Held => (self instanceof Obj && self.kind === title ? (self.inner as Held)
      : machine.fail('TypeError', `Method ${title}.prototype was called on incompatible receiver ${nameOf(self)}`));
    return { maker, behind, held };
  }
  const put = (made: Obj, entry: Value) => {
    if (!(entry instanceof Obj)) return machine.fail('TypeError', `Iterator value ${nameOf(entry)} is not an entry object`);
    call(made, 'set', [entry.get(machine, 0), entry.get(machine, 1)]);
  };
  const put1 = (made: Obj, value: Value) => void call(made, 'add', [value]);
  /** −0 and 0 are one key, and the first that came is the one that is given back. */
  const plain = (key: Value) => (key === 0 ? 0 : key);

  for (const title of ['Map', 'Set'] as const) {
    const { behind, held, maker } = offer(title, title === 'Map' ? put : put1);
    const walk = offerWalk(machine, `${title} Iterator`);
    const through = (what: 'keys' | 'values' | 'entries'): Method => [0, (_, self) => {
      const entries = held(self).entries();
      return walk.over(() => {
        const { value: entry, done } = entries.next();
        return done ? null : { value: what === 'keys' ? entry[0] : what === 'values' ? entry[1] : machine.list(entry) };
      });
    }];
    machine.equip(behind, {
      has: [1, (_, self, [key]) => held(self).has(key)],
      delete: [1, (_, self, [key]) => held(self).delete(key)],
      clear: [0, (_, self) => void held(self).clear() as undefined],
      forEach: [1, (_, self, [turn, on]) => {
        if (!isCallable(turn)) return machine.fail('TypeError', `${nameOf(turn)} is not a function`);
        held(self).forEach((value, key) => machine.call(turn, on, [value, key, self]));
        return undefined;
      }],
      values: through('values'),
      entries: through('entries'),
      ...(title === 'Map' ? {
        get: [1, (_, self, [key]) => held(self).get(key)],
        set: [2, (_, self, [key, value]) => {
          held(self).set(plain(key), value);
          return self;
        }],
        keys: through('keys'),
      } satisfies Record<string, Method> : {
        add: [1, (_, self, [value]) => {
          held(self).set(plain(value), plain(value));
          return self;
        }],
      } satisfies Record<string, Method>),
    });
    if (title === 'Set') behind.put('keys', behind.get(machine, 'values'), HIDDEN);
    behind.put(Symbol.iterator, behind.get(machine, title === 'Map' ? 'entries' : 'values'), HIDDEN);
    behind.put('size', machine.accessor(machine.native('get size', 0, (_, self) => held(self).size)), CONFIGURABLE | ACCESSOR);
    maker.put(Symbol.species, machine.accessor(machine.native('get [Symbol.species]', 0, (_, self) => self)), CONFIGURABLE | ACCESSOR);
    if (title === 'Set') addAlgebra(machine, behind, held);
    else machine.equip(maker, {
      groupBy: [2, (_, __, [items, turn]) => {
        const groups = new Map<Value, Value[]>();
        let i = 0;
        machine.each(items, (item) => {
          const key = plain(machine.call(turn, undefined, [item, i++]));
          const group = groups.get(key);
          if (group) group.push(item);
          else groups.set(key, [item]);
        });
        const made = new Obj(behind, 'Map');
        made.inner = new Map([...groups].map(([key, group]) => [key, machine.list(group)]));
        return made;
      }],
    });
  }

  for (const title of ['WeakMap', 'WeakSet'] as const) {
    const { behind, held } = offer(title, title === 'WeakMap' ? put : put1);
    const key = (value: Value) => (isUnique(value) ? value : machine.fail('TypeError', `Invalid value used ${title === 'WeakMap' ? 'as weak map key' : 'in weak set'}`));
    machine.equip(behind, {
      has: [1, (_, self, [value]) => held(self).has(value)],
      delete: [1, (_, self, [value]) => held(self).delete(value)],
      ...(title === 'WeakMap' ? {
        get: [1, (_, self, [value]) => held(self).get(value)],
        set: [2, (_, self, [value, given]) => {
          held(self).set(key(value), given);
          return self;
        }],
      } satisfies Record<string, Method> : {
        add: [1, (_, self, [value]) => {
          held(self).set(key(value), true);
          return self;
        }],
      } satisfies Record<string, Method>),
    });
  }

  // Nobody can find out whether something was given back. So what is held weakly is held like anything else, until the whole machine goes.
  const reference = new Obj(realm.object);
  machine.offer('WeakRef', 1, reference, (_, __, [value], target) => {
    if (!target || !isUnique(value)) return machine.fail('TypeError', 'WeakRef: invalid target');
    const made = new Obj(machine.lineOf(target, reference), 'WeakRef');
    made.inner = value;
    return made;
  });
  machine.equip(reference, { deref: [0, (_, self) => (self instanceof Obj ? (self.inner as Value) : undefined)] });
  reference.put(Symbol.toStringTag, 'WeakRef', CONFIGURABLE);

  // For the same reason there is never anything to tell to those who want to know what was given back.
  const registry = new Obj(realm.object);
  machine.offer('FinalizationRegistry', 1, registry, (_, __, [turn], target) => {
    if (!target || !isCallable(turn)) return machine.fail('TypeError', 'FinalizationRegistry: cleanup must be callable');
    const made = new Obj(machine.lineOf(target, registry), 'FinalizationRegistry');
    made.inner = new Set<Value>();
    return made;
  });
  const marks = (self: Value) => (self instanceof Obj && self.kind === 'FinalizationRegistry' ? (self.inner as Set<Value>)
    : machine.fail('TypeError', `${nameOf(self)} is not a FinalizationRegistry`));
  machine.equip(registry, {
    register: [2, (_, self, [value, kept, mark]) => {
      const known = marks(self);
      if (!isUnique(value) || value === kept) return machine.fail('TypeError', 'FinalizationRegistry.prototype.register: invalid target');
      if (isUnique(mark)) known.add(mark);
      return undefined;
    }],
    unregister: [1, (_, self, [mark]) => (isUnique(mark) ? marks(self).delete(mark) : machine.fail('TypeError', `Invalid unregisterToken ${nameOf(mark)}`))],
  });
  registry.put(Symbol.toStringTag, 'FinalizationRegistry', CONFIGURABLE);
}

/** What two sets have together, and the other questions about two of them. The other may be anything that can be asked as a set is. */
function addAlgebra(machine: Machine, behind: Obj, held: (self: Value) => Held) {
  function other(value: Value) {
    if (!(value instanceof Obj)) return machine.fail('TypeError', `${nameOf(value)} is not an object`);
    const size = toNumber(machine, value.get(machine, 'size'));
    if (Number.isNaN(size)) machine.fail('TypeError', "The 'size' property must be a number");
    const [has, keys] = ['has', 'keys'].map((name) => {
      const turn = value.get(machine, name);
      return isCallable(turn) ? turn : machine.fail('TypeError', `The '${name}' property must be a function`);
    });
    return {
      size: toLength(machine, size),
      has: (key: Value) => Boolean(machine.call(has, value, [key])),
      /** Goes through its keys until `visit` says true. */
      some(visit: (key: Value) => boolean): boolean {
        const walk = machine.call(keys, value, []) as Obj;
        const next = walk.get(machine, 'next');
        for (;;) {
          const result = machine.objectOf(machine.call(next, walk, []));
          if (result.get(machine, 'done')) return false;
          if (!visit(result.get(machine, 'value'))) continue;
          const end = walk.get(machine, 'return');
          if (isCallable(end)) machine.call(end, walk, []);
          return true;
        }
      },
    };
  }
  type Other = ReturnType<typeof other>;
  const answers = (run: (own: Held, with_: Other) => Value): Method => [1, (_, self, [value]) => run(held(self), other(value))];
  const makes = (run: (own: Held, with_: Other) => Iterable<Value>): Method => answers((own, with_) => {
    const made = new Obj(behind, 'Set');
    made.inner = new Map([...run(own, with_)].map((key) => [key, key]));
    return made;
  });
  const keysOf = (all: Other) => {
    const keys: Value[] = [];
    all.some((key) => !keys.push(key === 0 ? 0 : key));
    return keys;
  };
  machine.equip(behind, {
    union: makes((own, all) => new Set([...own.keys(), ...keysOf(all)])),
    intersection: makes((own, all) => (own.size <= all.size ? [...own.keys()].filter(all.has) : keysOf(all).filter((key) => own.has(key)))),
    difference: makes((own, all) => {
      if (own.size <= all.size) return [...own.keys()].filter((key) => !all.has(key));
      const gone = new Set(keysOf(all));
      return [...own.keys()].filter((key) => !gone.has(key));
    }),
    symmetricDifference: makes((own, all) => {
      const made = new Set(own.keys());
      for (const key of keysOf(all)) if (own.has(key)) made.delete(key); else made.add(key);
      return made;
    }),
    isSubsetOf: answers((own, all) => own.size <= all.size && [...own.keys()].every(all.has)),
    isSupersetOf: answers((own, all) => own.size >= all.size && !all.some((key) => !own.has(key))),
    isDisjointFrom: answers((own, all) => (own.size <= all.size ? ![...own.keys()].some(all.has) : !all.some((key) => own.has(key)))),
  });
}
