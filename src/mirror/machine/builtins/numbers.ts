/** Numbers, whole numbers of any length, and the functions that work on them. What the numbers come to is for the machine below to say. */

import { nameOf, toNumber, toNumeric, toSimple, toText, toWhole } from '../convert.ts';
import { method, type Machine, type Method } from '../frame.ts';
import { CONFIGURABLE, HIDDEN, Obj, type Value } from '../values.ts';

/** Functions of one number, of two and of many that mean the same above and below. */
const ONE = ['abs', 'acos', 'acosh', 'asin', 'asinh', 'atan', 'atanh', 'cbrt', 'ceil', 'clz32', 'cos', 'cosh', 'exp', 'expm1', 'floor', 'fround', 'log', 'log10', 'log1p', 'log2', 'round', 'sign', 'sin', 'sinh', 'sqrt', 'tan', 'tanh', 'trunc'] as const;
const TWO = ['atan2', 'imul', 'pow'] as const;
const MANY = ['hypot', 'max', 'min'] as const;

export function addNumbers(machine: Machine) {
  const { realm, globals } = machine;

  const math = machine.object();
  for (const name of ONE) machine.equip(math, { [name]: [1, (_, __, [value]) => Math[name](toNumber(machine, value))] });
  for (const name of TWO) machine.equip(math, { [name]: [2, (_, __, [a, b]) => Math[name](toNumber(machine, a), toNumber(machine, b))] });
  for (const name of MANY) machine.equip(math, { [name]: [2, (_, __, args) => Math[name](...args.map((value) => toNumber(machine, value)))] });
  for (const name of ['E', 'LN10', 'LN2', 'LOG10E', 'LOG2E', 'PI', 'SQRT1_2', 'SQRT2'] as const) math.put(name, Math[name], 0);
  math.put(Symbol.toStringTag, 'Math', CONFIGURABLE);
  // Chance as well is the same in every run, or nobody could look at one twice. (Mulberry32.)
  let seed = 0x2f6e2b1;
  machine.equip(math, { random: [0, () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  }] });
  globals.put('Math', math, HIDDEN);

  /** The class of one kind of simple value, and how its methods get at the value that they are called on. */
  function offer(title: 'Number' | 'BigInt', make: (args: Value[]) => number | bigint) {
    const kind = title.toLowerCase();
    const behind = (realm[kind] = new Obj(realm.object, title === 'Number' ? kind : 'Object'));
    if (title === 'Number') behind.inner = 0;
    const maker = machine.offer(title, 1, behind, (_, __, args, target) => {
      if (target && title === 'BigInt') return machine.fail('TypeError', 'BigInt is not a constructor');
      const value = make(args);
      if (!target) return value;
      const box = machine.wrap(value);
      box.proto = machine.lineOf(target, behind);
      return box;
    });
    const own = (self: Value, what: string) => (typeof self === kind ? self : self instanceof Obj && self.kind === kind ? self.inner
      : machine.fail('TypeError', `${title}.prototype.${what} requires that 'this' be a ${title}`)) as number | bigint;
    const radix = (value: Value): number => {
      const base = value === undefined ? 10 : toWhole(machine, value);
      return base >= 2 && base <= 36 ? base : machine.fail('RangeError', 'toString() radix must be between 2 and 36');
    };
    machine.equip(behind, {
      toString: method(1, (_, self, [base]) => own(self, 'toString').toString(radix(base))),
      toLocaleString: method(0, (_, self) => own(self, 'toLocaleString').toLocaleString('en-US')),
      valueOf: method(0, (_, self) => own(self, 'valueOf')),
    });
    return { maker, behind, own };
  }

  const number = offer('Number', (args) => (args.length ? Number(toNumeric(machine, args[0])) : 0));
  const digits = (name: 'toFixed' | 'toExponential' | 'toPrecision'): Method => [1, (_, self, [count]) => {
    const value = number.own(self, name) as number;
    const places = count === undefined ? undefined : toWhole(machine, count);
    return machine.borrow(() => value[name](places));
  }];
  machine.equip(number.behind, { toFixed: digits('toFixed'), toExponential: digits('toExponential'), toPrecision: digits('toPrecision') });
  for (const name of ['EPSILON', 'MAX_SAFE_INTEGER', 'MAX_VALUE', 'MIN_SAFE_INTEGER', 'MIN_VALUE', 'NaN', 'NEGATIVE_INFINITY', 'POSITIVE_INFINITY'] as const) number.maker.put(name, Number[name], 0);
  for (const name of ['isFinite', 'isInteger', 'isNaN', 'isSafeInteger'] as const) machine.equip(number.maker, { [name]: [1, (_, __, [value]) => Number[name](value)] });
  const forAddress = (turn: (text: string) => string, value: Value) => {
    const text = toText(machine, value);
    return machine.borrow(() => turn(text));
  };
  machine.equip(globals, {
    parseInt: [2, (_, __, [value, base]) => parseInt(toText(machine, value), toWhole(machine, base))],
    parseFloat: [1, (_, __, [value]) => parseFloat(toText(machine, value))],
    encodeURIComponent: [1, (_, __, [value]) => forAddress(encodeURIComponent, value)],
    decodeURIComponent: [1, (_, __, [value]) => forAddress(decodeURIComponent, value)],
    encodeURI: [1, (_, __, [value]) => forAddress(encodeURI, value)],
    decodeURI: [1, (_, __, [value]) => forAddress(decodeURI, value)],
    isNaN: [1, (_, __, [value]) => Number.isNaN(toNumber(machine, value))],
    isFinite: [1, (_, __, [value]) => Number.isFinite(toNumber(machine, value))],
  });
  for (const name of ['parseInt', 'parseFloat']) number.maker.put(name, globals.get(machine, name), HIDDEN);

  /** `takes`: whether a number will do as well, which it does only where somebody asks for the change by name. */
  const long = (value: Value, takes: boolean): bigint => {
    const simple = toSimple(machine, value, 'number');
    if (typeof simple === 'symbol' || simple === undefined || simple === null || (typeof simple === 'number' && !takes)) {
      return machine.fail('TypeError', `Cannot convert ${nameOf(simple)} to a BigInt`);
    }
    return machine.borrow(() => BigInt(simple));
  };
  const whole = offer('BigInt', ([value]) => long(value, true));
  whole.behind.put(Symbol.toStringTag, 'BigInt', CONFIGURABLE);
  for (const name of ['asIntN', 'asUintN'] as const) {
    machine.equip(whole.maker, { [name]: [2, (_, __, [bits, value]) => {
      const width = toWhole(machine, bits);
      return machine.borrow(() => BigInt[name](width, long(value, false)));
    }] });
  }
}
