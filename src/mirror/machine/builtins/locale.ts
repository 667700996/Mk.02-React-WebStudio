/**
 * # As people write it
 *
 * Where the comma goes in a large number, and how a day is called in another language, is known to the machine below, which has tables of it
 * for hundreds of languages. So here nothing is worked out. What the program asks for is carried down, and what comes back is carried up.
 *
 * Only what would differ from one computer to the next is settled here: a program that names no language gets that of the United States,
 * one that names no time zone gets none at all, and the clock is that of the machine.
 */

import { nameOf, toNumber, toSimple, toText } from '../convert.ts';
import type { Machine, Method } from '../frame.ts';
import { ACCESSOR, CONFIGURABLE, HIDDEN, List, Obj, type Value } from '../values.ts';

/** Lists and plain objects of the program as those of the machine below. */
function carryDown(machine: Machine, value: Value): unknown {
  if (!(value instanceof Obj)) return value;
  if (value instanceof List) return value.items.map((each) => carryDown(machine, each));
  const plain = machine.object();
  machine.copyInto(plain, value, []);
  return Object.fromEntries(plain.keys().map((key) => [key, carryDown(machine, plain.get(machine, key))]));
}
function carryUp(machine: Machine, value: unknown): Value {
  if (typeof value !== 'object' || value === null) return value as Value;
  if (Array.isArray(value)) return machine.list(value.map((each) => carryUp(machine, each)));
  const made = machine.object();
  for (const [name, each] of Object.entries(value)) made.put(name, carryUp(machine, each));
  return made;
}

/** What time it is for a program. It begins at the beginning of 2026, whenever it runs. */
export const timeNow = (machine: Machine) => Date.UTC(2026, 0, 1) + machine.jobs.now;

type Options = Record<string, unknown>;
const LANGUAGE = 'en-US';

/** What a program says about language and form, with what it has left open filled in. */
function wishes(machine: Machine, places: Value, options: Value): [places: string[], options: Options] {
  if (options === null) machine.fail('TypeError', 'Cannot convert undefined or null to object');
  return [(carryDown(machine, places) ?? LANGUAGE) as string[], (carryDown(machine, options) ?? {}) as Options];
}
const withZone = (options: Options) => ({ ...options, timeZone: (options.timeZone as string | undefined) ?? 'UTC' });

export function localDate(
  machine: Machine, time: number, name: 'toLocaleString' | 'toLocaleDateString' | 'toLocaleTimeString', places: Value, options: Value,
): string {
  const [language, form] = wishes(machine, places, options);
  return machine.borrow(() => new Date(time)[name](language, withZone(form)));
}

type Formatter = { format(value: unknown): string; resolvedOptions(): object };
type FormatterClass = { new (places: string[], options: Options): Formatter; supportedLocalesOf(places: string[], options: Options): string[] };

/** Comes after whatever makes the objects behind numbers and BigInts. Where there are none yet, it makes them itself. */
export function addLocale(machine: Machine) {
  const { realm } = machine;
  for (const kind of ['number', 'bigint'] as const) {
    const line = (realm[kind] ??= new Obj(realm.object, kind));
    machine.equip(line, { toLocaleString: [0, (_, self, [places, options]) => {
      const value = self instanceof Obj && self.kind === kind ? (self.inner as Value) : self;
      if (typeof value !== kind) return machine.fail('TypeError', `toLocaleString requires that 'this' be a ${kind}, not ${nameOf(self)}`);
      const wanted = wishes(machine, places, options);
      return machine.borrow(() => (value as number).toLocaleString(...wanted));
    }] as Method });
  }

  const intl = machine.object();
  /** `turn` makes of a value of the program what this one formats. */
  const offer = (name: 'NumberFormat' | 'DateTimeFormat', methods: string[], turn: (value: Value) => unknown, settle: (options: Options) => Options) => {
    const Host = Intl[name] as unknown as FormatterClass;
    const line = new Obj(realm.object);
    const formatterOf = (self: Value) => (self instanceof Obj && self.kind === name ? (self.inner as Formatter)
      : machine.fail('TypeError', `Method called on incompatible receiver ${nameOf(self)}`));
    const maker = machine.native(name, 0, (_, __, [places, options], target) => {
      const [language, form] = wishes(machine, places, options);
      const made = new Obj(machine.lineOf(target, line), name);
      made.inner = machine.borrow(() => new Host(language, settle(form)));
      return made;
    }, true);
    maker.put('prototype', line, 0);
    line.put('constructor', maker, HIDDEN);
    line.put(Symbol.toStringTag, `Intl.${name}`, CONFIGURABLE);
    machine.equip(maker, { supportedLocalesOf: [1, (_, __, [places, options]) => {
      const wanted = wishes(machine, places ?? machine.list(), options);
      return carryUp(machine, machine.borrow(() => Host.supportedLocalesOf(...wanted)));
    }] });

    // `format` is handed around on its own, so it must know whose it is. It is made once for each.
    const made = new WeakMap<Formatter, Obj>();
    line.put('format', machine.accessor(machine.native('get format', 0, (_, self) => {
      const formatter = formatterOf(self);
      if (!made.has(formatter)) {
        made.set(formatter, machine.native('', 1, (__, ___, [value]) => {
          const given = turn(value);
          return machine.borrow(() => formatter.format(given));
        }));
      }
      return made.get(formatter);
    })), CONFIGURABLE | ACCESSOR);
    for (const method of methods) {
      const length = method.startsWith('formatRange') ? 2 : 1;
      machine.equip(line, { [method]: [length, (_, self, args) => {
        const formatter = formatterOf(self) as unknown as Record<string, (...given: unknown[]) => unknown>;
        if (length === 2 && (args[0] === undefined || args[1] === undefined)) machine.fail('TypeError', 'A range needs a beginning and an end');
        const given = Array.from({ length }, (__, i) => turn(args[i]));
        return carryUp(machine, machine.borrow(() => formatter[method](...given)));
      }] });
    }
    machine.equip(line, { resolvedOptions: [0, (_, self) => carryUp(machine, formatterOf(self).resolvedOptions())] });
    intl.put(name, maker, HIDDEN);
  };
  const methods = ['formatToParts', 'formatRange', 'formatRangeToParts'];
  offer('NumberFormat', methods, (value) => toSimple(machine, value, 'number'), (options) => options);
  offer('DateTimeFormat', methods, (value) => (value === undefined ? timeNow(machine) : toNumber(machine, value)), withZone);

  machine.equip(intl, { getCanonicalLocales: [1, (_, __, [places]) => {
    const wanted = places instanceof Obj ? carryDown(machine, places) : places === undefined ? [] : toText(machine, places);
    return carryUp(machine, machine.borrow(() => Intl.getCanonicalLocales(wanted as string[])));
  }] });
  intl.put(Symbol.toStringTag, 'Intl', CONFIGURABLE);
  machine.globals.put('Intl', intl, HIDDEN);
}
