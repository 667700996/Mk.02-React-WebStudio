/**
 * Operators. Two numbers are by far the most common case and are dealt with at once. Everything else is turned into simple values first, and
 * then the machine below does the rest. What it refuses, such as a BigInt beside a number, is refused here in the same words.
 */

import { isLooselyEqual, nameOf, toKey, toNumeric, toSimple, toText, typeOf } from '../convert.ts';
import type { Frame, Machine, StepBody } from '../frame.ts';
import { isCallable, Obj, PrivateName, type Value } from '../values.ts';

type Numeric = number & bigint;

/** From here on to reckon with a whole number takes so long that it counts as more than one step. */
const HEAVY = 2n ** 65536n;
/** What came of one, when its steps are taken off. */
function paid(machine: Machine, value: number | bigint): number | bigint {
  if (typeof value === 'bigint' && (value > HEAVY || value < -HEAVY)) machine.steps -= value.toString(16).length >> 2;
  return value;
}

/** A step that works on two values. `of` may do as if both were numbers, or both BigInts. */
const arithmetic = (of: (a: Numeric, b: Numeric) => number | bigint): StepBody => (frame) => {
  const b = frame.pop();
  const a = frame.pop();
  if (typeof a === 'number' && typeof b === 'number') return frame.push(of(a as Numeric, b as Numeric));
  const { machine } = frame;
  const left = toNumeric(machine, a) as Numeric;
  const right = toNumeric(machine, b) as Numeric;
  frame.push(paid(machine, machine.borrow(() => of(left, right))));
};

const comparison = (of: (a: number, b: number) => boolean): StepBody => (frame) => {
  const b = frame.pop();
  const a = frame.pop();
  if (typeof a === 'number' && typeof b === 'number') return frame.push(of(a, b));
  const { machine } = frame;
  const left = toSimple(machine, a, 'number') as number;
  const right = toSimple(machine, b, 'number') as number;
  frame.push(machine.borrow(() => of(left, right)));
};

function add(frame: Frame) {
  const b = frame.pop();
  const a = frame.pop();
  if ((typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string')) return frame.push((a as string) + (b as string));
  const { machine } = frame;
  const left = toSimple(machine, a);
  const right = toSimple(machine, b);
  if (typeof left === 'string' || typeof right === 'string') return frame.push(toText(machine, left) + toText(machine, right));
  frame.push(machine.borrow(() => (toNumeric(machine, left) as number) + (toNumeric(machine, right) as number)));
}

const one = (value: number | bigint) => (typeof value === 'bigint' ? 1n : 1) as Numeric;
const unary = (of: (a: Numeric) => Value): StepBody => (frame) => {
  const value = frame.pop();
  frame.push(of((typeof value === 'number' ? value : toNumeric(frame.machine, value)) as Numeric));
};

export const OPERATORS = {
  ADD: add,
  SUBTRACT: arithmetic((a, b) => a - b),
  MULTIPLY: arithmetic((a, b) => a * b),
  DIVIDE: arithmetic((a, b) => a / b),
  REMAINDER: arithmetic((a, b) => a % b),
  POWER: arithmetic((a, b) => a ** b),
  BIT_AND: arithmetic((a, b) => a & b),
  BIT_OR: arithmetic((a, b) => a | b),
  BIT_XOR: arithmetic((a, b) => a ^ b),
  SHIFT_LEFT: arithmetic((a, b) => a << b),
  SHIFT_RIGHT: arithmetic((a, b) => a >> b),
  SHIFT_RIGHT_FILL: arithmetic((a, b) => a >>> b),
  LESS: comparison((a, b) => a < b),
  LESS_OR_SAME: comparison((a, b) => a <= b),
  MORE: comparison((a, b) => a > b),
  MORE_OR_SAME: comparison((a, b) => a >= b),

  SAME(frame) {
    const b = frame.pop();
    frame.push(frame.pop() === b);
  },
  NOT_SAME(frame) {
    const b = frame.pop();
    frame.push(frame.pop() !== b);
  },
  EQUAL(frame) {
    const b = frame.pop();
    frame.push(isLooselyEqual(frame.machine, frame.pop(), b));
  },
  NOT_EQUAL(frame) {
    const b = frame.pop();
    frame.push(!isLooselyEqual(frame.machine, frame.pop(), b));
  },

  NOT: (frame) => frame.push(!frame.pop()),
  NEGATE: unary((a) => -a),
  TO_NUMBER(frame) {
    const value = frame.pop();
    if (typeof value === 'bigint') frame.machine.fail('TypeError', 'Cannot convert a BigInt value to a number');
    const numeric = toNumeric(frame.machine, value);
    if (typeof numeric === 'bigint') frame.machine.fail('TypeError', 'Cannot convert a BigInt value to a number');
    frame.push(numeric);
  },
  /** As ++ needs it, which leaves a BigInt what it is. */
  TO_NUMERIC: unary((a) => a),
  TO_TEXT: (frame) => frame.push(toText(frame.machine, frame.pop())),
  TO_KEY: (frame) => frame.push(toKey(frame.machine, frame.pop())),
  FLIP: unary((a) => ~a),
  UP: unary((a) => a + one(a)),
  DOWN: unary((a) => a - one(a)),
  TYPE_OF: (frame) => frame.push(typeOf(frame.pop())),

  IN(frame) {
    const { machine } = frame;
    const target = frame.pop();
    const key = frame.pop();
    if (!(target instanceof Obj)) return machine.fail('TypeError', `Cannot use 'in' operator to search for ${nameOf(key)} in ${String(target)}`);
    if ((key as unknown) instanceof PrivateName) return frame.push(target.secrets?.has(key as unknown as PrivateName) ?? false);
    frame.push(target.has(machine, toKey(machine, key)));
  },
  INSTANCE_OF(frame) {
    const { machine } = frame;
    const maker = frame.pop();
    const value = frame.pop();
    if (!(maker instanceof Obj)) return machine.fail('TypeError', "Right-hand side of 'instanceof' is not an object");
    const own = maker.get(machine, Symbol.hasInstance);
    if (own !== undefined && own !== null) return frame.push(Boolean(machine.call(own, maker, [value])));
    if (!isCallable(maker)) return machine.fail('TypeError', "Right-hand side of 'instanceof' is not callable");
    frame.push(machine.isMadeBy(value, maker));
  },
} satisfies Record<string, StepBody>;
