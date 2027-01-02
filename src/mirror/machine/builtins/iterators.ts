/**
 * # Iterators that are made of others
 *
 * `map`, `filter` and their like on an iterator do nothing when they are called. They hand back another iterator, and only when that is
 * asked does it ask the one behind it. So a chain of them goes through something endless without a single list in between.
 *
 * Whoever stops early has to say so to the one behind, since that may have something to put away. And if a function of the program throws
 * on the way, the one behind is told too, but what was thrown is what counts.
 */

import { nameOf, toNumber } from '../convert.ts';
import { Thrown, type Machine, type Method } from '../frame.ts';
import { attempt, endsOf, newPromise, whenSettled } from '../jobs.ts';
import { resultOf } from '../sleepers.ts';
import { asked, stepperOf } from '../steps/iteration.ts';
import { Accessor, ACCESSOR, CONFIGURABLE, isCallable, List, Obj, type Key, type NativeBody, type Value } from '../values.ts';

/** An iterator and its method, which is looked up only once. */
type Source = { iterator: Obj; turn: Value };
type Found = { value: Value } | null;
/** One that is made of others. `sources`: who has to be told if it ends early, the nearest first. */
type Made = { supply: () => Found; sources: () => Source[]; state: 'asleep' | 'awake' | 'done' };

const TITLE = 'Iterator Helper';

export function addIterators(machine: Machine) {
  const { realm } = machine;
  const line = realm.iterator;

  const sourceOf = (self: Value): Source => (self instanceof Obj ? { iterator: self, turn: self.get(machine, 'next') }
    : machine.fail('TypeError', `Iterator.prototype method called on ${nameOf(self)}, which is not an object`));
  function ask({ iterator, turn }: Source): Found {
    const result = machine.call(turn, iterator, []);
    if (!(result instanceof Obj)) return machine.fail('TypeError', `Iterator result ${nameOf(result)} is not an object`);
    return result.get(machine, 'done') ? null : { value: result.get(machine, 'value') };
  }
  function close(iterator: Obj) {
    const end = iterator.get(machine, 'return');
    if (end === undefined || end === null) return;
    if (!(machine.call(end, iterator, []) instanceof Obj)) machine.fail('TypeError', 'The result of return is not an object');
  }
  /** Runs something that may throw. Then the iterator is closed, and nobody hears what it says to that. */
  function guarded<Result>(iterator: Obj, run: () => Result): Result {
    try {
      return run();
    } catch (error) {
      if (error instanceof Thrown) attempt(() => void close(iterator) as undefined, () => {});
      throw error;
    }
  }
  const needed = (self: Value, turn: Value) => {
    if (!(self instanceof Obj)) return machine.fail('TypeError', `${nameOf(self)} is not an object`);
    return guarded(self, () => (isCallable(turn) ? turn : machine.fail('TypeError', `${nameOf(turn)} is not a function`)));
  };
  /** What can be gone through, or is an iterator already. A text counts only where `isText` allows it. */
  function opened(value: Value, isText: boolean): Source {
    if (!(value instanceof Obj) && !(isText && typeof value === 'string')) return machine.fail('TypeError', `${nameOf(value)} is not an object`);
    const open = machine.objectOf(value).get(machine, Symbol.iterator, value);
    return sourceOf(open === undefined || open === null ? value : machine.call(open, value, []));
  }

  // The iterators that are made of others.
  const behind = new Obj(line);
  const madeOf = (self: Value, name: string) => (self instanceof Obj && self.kind === TITLE ? (self.inner as Made)
    : machine.fail('TypeError', `${TITLE}.prototype.${name} called on incompatible receiver ${nameOf(self)}`));
  const wake = (made: Made) => {
    if (made.state === 'awake') machine.fail('TypeError', 'Generator is already running');
    made.state = 'awake';
  };
  machine.equip(behind, {
    next: [0, (_, self) => {
      const made = madeOf(self, 'next');
      if (made.state === 'done') return resultOf(machine, undefined, true);
      wake(made);
      let found: Found = null;
      try {
        found = made.supply();
      } finally {
        made.state = found ? 'asleep' : 'done';
      }
      return resultOf(machine, found?.value, !found);
    }],
    return: [0, (_, self) => {
      const made = madeOf(self, 'return');
      if (made.state !== 'done') {
        wake(made);
        made.state = 'done';
        const [nearest, outer] = made.sources();
        if (outer) guarded(outer.iterator, () => close(nearest.iterator));
        close((outer ?? nearest).iterator);
      }
      return resultOf(machine, undefined, true);
    }],
  });
  behind.put(Symbol.toStringTag, TITLE, CONFIGURABLE);
  const make = (supply: Made['supply'], sources: Made['sources']): Obj => {
    const made = new Obj(behind, TITLE);
    made.inner = { supply, sources, state: 'asleep' } satisfies Made;
    return made;
  };

  /** One that gives out something for each value, or nothing. `null` in place of a find goes on to the next. */
  const each = (turnInto: (value: Value, answer: (value: Value) => Value) => Found): Method => [1, (_, self, [turn]) => {
    const wanted = needed(self, turn);
    const source = sourceOf(self);
    let i = 0;
    return make(() => {
      for (let next = ask(source); next; next = ask(source)) {
        const { value } = next;
        const found = guarded(source.iterator, () => turnInto(value, (given) => machine.call(wanted, undefined, [given, i++])));
        if (found) return found;
      }
      return null;
    }, () => [source]);
  }];
  /** One that counts. */
  const counting = (supplyOf: (source: Source, count: number) => Made['supply']): Method => [1, (_, self, [count]) => {
    if (!(self instanceof Obj)) return machine.fail('TypeError', `${nameOf(self)} is not an object`);
    const many = guarded(self, () => {
      const given = Math.trunc(toNumber(machine, count));
      return given >= 0 ? given : machine.fail('RangeError', `${nameOf(count)} must be positive`);
    });
    const source = sourceOf(self);
    return make(supplyOf(source, many), () => [source]);
  }];
  machine.equip(line, {
    map: each((value, answer) => ({ value: answer(value) })),
    filter: each((value, answer) => (answer(value) ? { value } : null)),
    take: counting((source, count) => () => {
      if (count-- > 0) return ask(source);
      close(source.iterator);
      return null;
    }),
    drop: counting((source, count) => () => {
      for (; count > 0; count--) if (!ask(source)) return null;
      return ask(source);
    }),
    flatMap: [1, (_, self, [turn]) => {
      const wanted = needed(self, turn);
      const source = sourceOf(self);
      let inner: Source | null = null;
      let i = 0;
      return make(() => {
        for (;;) {
          if (inner) {
            const now: Source = inner;
            const found = guarded(source.iterator, () => ask(now));
            if (found) return found;
          }
          inner = null;
          const next = ask(source);
          if (!next) return null;
          inner = guarded(source.iterator, () => opened(machine.call(wanted, undefined, [next.value, i++]), false));
        }
      }, () => (inner ? [inner, source] : [source]));
    }],
  });

  /** Goes through all that is left, until an answer is found. Then the iterator is closed. */
  const until = (judge: (value: Value, answer: Value) => Found, otherwise: Value): Method => [1, (_, self, [turn]) => {
    const wanted = needed(self, turn);
    const source = sourceOf(self);
    let i = 0;
    for (let next = ask(source); next; next = ask(source)) {
      const { value } = next;
      const answer = guarded(source.iterator, () => judge(value, machine.call(wanted, undefined, [value, i++])));
      if (!answer) continue;
      close(source.iterator);
      return answer.value;
    }
    return otherwise;
  }];
  machine.equip(line, {
    some: until((_, answer) => (answer ? { value: true } : null), false),
    every: until((_, answer) => (answer ? null : { value: false }), true),
    find: until((value, answer) => (answer ? { value } : null), undefined),
    forEach: until(() => null, undefined),
    toArray: [0, (_, self) => {
      const source = sourceOf(self);
      const items: Value[] = [];
      for (let next = ask(source); next; next = ask(source)) items.push(next.value);
      return machine.list(items);
    }],
    reduce: [1, (_, self, args) => {
      const wanted = needed(self, args[0]);
      const source = sourceOf(self);
      const first = args.length > 1 ? { value: args[1] } : ask(source);
      if (!first) return machine.fail('TypeError', 'Reduce of a done iterator with no initial value');
      let [sum, i] = [first.value, args.length > 1 ? 0 : 1];
      for (let next = ask(source); next; next = ask(source)) {
        const { value } = next;
        sum = guarded(source.iterator, () => machine.call(wanted, undefined, [sum, value, i++]));
      }
      return sum;
    }],
  });

  // The class. Nobody makes one of its own, but others may be built on it.
  const wrapped = new Obj(line);
  const inside = (self: Value) => (self instanceof Obj && self.kind === 'Wrapped Iterator' ? (self.inner as Source)
    : machine.fail('TypeError', `${nameOf(self)} is not a wrapped iterator`));
  machine.equip(wrapped, {
    next: [0, (_, self) => machine.call(inside(self).turn, inside(self).iterator, [])],
    return: [0, (_, self) => {
      const { iterator } = inside(self);
      const end = iterator.get(machine, 'return');
      return end === undefined || end === null ? resultOf(machine, undefined, true) : machine.call(end, iterator, []);
    }],
  });
  const maker: Obj = machine.offer('Iterator', 0, line, (_, __, ___, target) => (target && target !== maker ? new Obj(machine.lineOf(target, line))
    : machine.fail('TypeError', target ? 'Abstract class Iterator not directly constructable' : "Constructor Iterator requires 'new'")), {
    from: [1, (_, __, [value]) => {
      const source = opened(value, true);
      if (machine.isMadeBy(source.iterator, maker)) return source.iterator;
      const made = new Obj(wrapped, 'Wrapped Iterator');
      made.inner = source;
      return made;
    }],
  });
  // Old programs set these two on objects that stand before this one. So setting them there must not fail, as it would with a fixed value.
  const soft = (key: Key, value: Value) => {
    const set: NativeBody = (_, self, [given]) => {
      if (!(self instanceof Obj) || self === line) return machine.fail('TypeError', `Cannot assign to ${String(key)} here`);
      self.put(key, given);
      return undefined;
    };
    line.put(key, new Accessor(machine.native('get', 0, () => value), machine.native('set', 1, set)), CONFIGURABLE | ACCESSOR);
  };
  soft(Symbol.toStringTag, 'Iterator');
  soft('constructor', maker);

  addLists(machine);
}

/** `Array.fromAsync`: a list of things that have to be waited for, one after the other. */
function addLists(machine: Machine) {
  const lists = machine.realm.list.get(machine, 'constructor') as Obj;
  machine.equip(lists, { fromAsync: [1, (_, __, [source, turn, on]) => {
    const promise = newPromise(machine);
    const { resolve, reject } = endsOf(machine, promise);
    attempt(() => {
      if (turn !== undefined && !isCallable(turn)) machine.fail('TypeError', `${nameOf(turn)} is not a function`);
      const from = machine.objectOf(source);
      const isOpen = [Symbol.asyncIterator, Symbol.iterator].some((way) => (from.get(machine, way, source) ?? null) !== null);
      const { iterator, turn: step, isLifted } = stepperOf(machine, isOpen ? source : machine.call(lists.get(machine, 'from'), lists, [source]), true);
      const items: Value[] = [];
      const stop = (reason: Value) => {
        attempt(() => {
          const end = iterator.get(machine, 'return');
          return isCallable(end) ? machine.call(end, iterator, []) : undefined;
        }, () => {});
        reject(reason);
      };
      const take = (value: Value) => {
        items.push(value);
        next();
      };
      const next = () => whenSettled(machine, asked(machine, isLifted, () => machine.call(step, iterator, [])), (result) => void attempt(() => {
        if (!(result instanceof Obj)) return machine.fail('TypeError', `Iterator result ${nameOf(result)} is not an object`);
        if (result.get(machine, 'done')) return void resolve(new List(machine.realm.list, items)) as undefined;
        const value = result.get(machine, 'value');
        if (turn === undefined) return void take(value) as undefined;
        const given = attempt(() => machine.call(turn, on, [value, items.length]), stop);
        if (given) whenSettled(machine, given.value, take, stop);
        return undefined;
      }, reject), reject);
      next();
      return undefined;
    }, reject);
    return promise;
  }] });
}
