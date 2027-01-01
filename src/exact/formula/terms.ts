/**
 * # Terms
 *
 * What stands on either side of an equation, as a graph: a part that occurs twice is made once. A term is built from few kinds of steps.
 * Subtraction and division are among them, because rewriting them would cost accuracy, while a tangent is a sine over a cosine and needs
 * no step of its own.
 *
 * Numbers alone are worked out at once, as fractions. Nothing is simplified that would change where a term has a value: `0 · (1/x)` is
 * zero everywhere except at one place, and that place belongs to the picture.
 */

import { rootBelow } from '../numbers/fixed.ts';
import { compare, fraction, isWithin, minus, ONE, over, plus, raised, times, ZERO, type Fraction } from '../numbers/fraction.ts';

export type Step = 'number' | 'pi' | 'x' | 'y' | 'add' | 'subtract' | 'multiply' | 'divide' | 'power' | 'root' | 'exp' | 'log' | 'sin' | 'cos' | 'atan' | 'abs' | 'floor' | 'sign' | 'side' | 'min' | 'max';
/** `side` is only met in how a term grows: −1 below zero and 1 above, and at zero itself whichever is there already. */
export type Term = {
  readonly id: number;
  readonly step: Step;
  readonly a: Term | null;
  readonly b: Term | null;
  /** For a number its value, for a power or a root which one. */
  readonly value: Fraction | null;
  /** Whether it has a value for every x and y. */
  readonly total: boolean;
};
export type Terms = ReturnType<typeof createTerms>;

/** Steps that have a value wherever what they are made of has one. */
const TOTAL = new Set<Step>(['add', 'subtract', 'multiply', 'exp', 'sin', 'cos', 'atan', 'abs', 'floor', 'sign', 'min', 'max']);
/** Steps that make a fraction of fractions. */
const EXACT: Partial<Record<Step, (a: Fraction, b: Fraction) => Fraction>> = {
  abs: (a) => (a.over < 0n ? minus(ZERO, a) : a),
  floor: ({ over: up, under }) => fraction(up / under - (up < 0n && up % under ? 1n : 0n)),
  sign: ({ over: up }) => fraction(up < 0n ? -1n : up && 1n),
  min: (a, b) => (compare(a, b) < 0 ? a : b),
  max: (a, b) => (compare(a, b) > 0 ? a : b),
};
/** What some steps make of zero: zero, or one. */
const AT_ZERO: Partial<Record<Step, 0 | 1>> = { sin: 0, atan: 0, exp: 1, cos: 1 };
/** Powers of powers are one power, up to this. The machines count steps in 32 bits. */
const HIGHEST = 2 ** 20;

export const isNumber = (term: Term, value?: Fraction): term is Term & { value: Fraction } => term.step === 'number' && (!value || compare(term.value!, value) === 0);

/** Terms as they are written, or with what can be said more shortly put so. */
export function createTerms(isPlain = false) {
  const known = new Map<string, Term>();
  /** What terms were called that have no step of their own, such as a tangent, and what it was taken of. */
  const called = new Map<Term, readonly [name: string, ...of: Term[]]>();
  function make(step: Step, a: Term | null = null, b: Term | null = null, value: Fraction | null = null): Term {
    const key = `${step},${a?.id},${b?.id},${value?.over}/${value?.under}`;
    let term = known.get(key);
    if (!term) {
      const whole = !a || (a.total && (!b || b.total));
      const isKnown = !!a && isNumber(a) && ((step === 'root' && a.value.over >= 0n) || (step === 'log' && a.value.over > 0n));
      const total = whole && (!a || isKnown || TOTAL.has(step) || (step === 'power' && value!.over >= 0n) || (step === 'root' && value!.over % 2n === 1n));
      known.set(key, (term = { id: known.size, step, a, b, value, total }));
    }
    return term;
  }

  const number = (value: Fraction) => make('number', null, null, value);
  const [zero, one] = [number(ZERO), number(ONE)];

  function add(a: Term, b: Term): Term {
    if (isNumber(a) && isNumber(b)) return number(plus(a.value, b.value));
    if (isNumber(a, ZERO)) return b;
    if (isNumber(b, ZERO)) return a;
    return a.id < b.id ? make('add', a, b) : make('add', b, a);
  }
  function subtract(a: Term, b: Term): Term {
    if (isNumber(a) && isNumber(b)) return number(minus(a.value, b.value));
    if (isNumber(b, ZERO)) return a;
    if (a === b && a.total) return zero;
    return make('subtract', a, b);
  }
  function multiply(a: Term, b: Term): Term {
    if (isNumber(a) && isNumber(b)) return number(times(a.value, b.value));
    if (isNumber(b)) return multiply(b, a);
    if (isNumber(a, ZERO) && b.total) return zero;
    if (isNumber(a, ONE)) return b;
    if (a === b) return power(a, 2);
    return a.id < b.id ? make('multiply', a, b) : make('multiply', b, a);
  }
  function divide(a: Term, b: Term): Term {
    if (isNumber(b) && b.value.over) return isNumber(a) ? number(over(a.value, b.value)) : multiply(number(over(ONE, b.value)), a);
    // Over its own size a number leaves its sign, and none where it is zero.
    if (!isPlain && ((b.step === 'abs' && b.a === a) || (a.step === 'abs' && a.a === b))) return make('divide', one, apply('sign', b.step === 'abs' ? a : b));
    return make('divide', a, b);
  }
  function power(a: Term, n: number): Term {
    if (n === 1) return a;
    if (n === 0 && a.total) return one;
    if (isNumber(a) && isWithin(a.value, n) && (n > 0 || a.value.over)) return number(raised(a.value, n));
    if (a.step === 'power' && n > 0 && a.value!.over > 0n && n * Number(a.value!.over) <= HIGHEST) return power(a.a!, n * Number(a.value!.over));
    return make('power', a, null, fraction(BigInt(n)));
  }
  /** The number whose n-th power is `a`. With an odd n there is one for numbers below zero as well. */
  function root(a: Term, n: number): Term {
    if (n === 1) return a;
    if (isNumber(a) && (a.value.over >= 0n || n % 2)) {
      const { over: up, under } = a.value;
      const [high, low] = [rootBelow(up < 0n ? -up : up, n), rootBelow(under, n)];
      if (high ** BigInt(n) === (up < 0n ? -up : up) && low ** BigInt(n) === under) return number(fraction(up < 0n ? -high : high, low));
    }
    if (!isPlain && a.step === 'power' && a.value!.over === BigInt(n)) return n % 2 ? a.a! : apply('abs', a.a!);
    return make('root', a, null, fraction(BigInt(n)));
  }
  /** Any other step, of one term or two. */
  function apply(step: Step, a: Term, b: Term | null = null): Term {
    if (step === 'log' && a.step === 'exp') return a.a!;
    // A power of e is above zero, so the other factor alone decides whether there is a logarithm.
    if (!isPlain && step === 'log' && a.step === 'multiply') for (const [one, other] of [[a.a!, a.b!], [a.b!, a.a!]]) if (one.step === 'exp') return add(apply('log', other), one.a!);
    if (isNumber(a, ZERO) && step in AT_ZERO) return AT_ZERO[step] ? one : zero;
    if (isNumber(a, ONE) && step === 'log') return zero;
    const exact = isNumber(a) && (b ? isNumber(b) && EXACT[step]?.(a.value, b.value) : EXACT[step]?.(a.value, ZERO));
    return exact ? number(exact) : make(step, a, b);
  }

  /** How a term grows along x or y, wherever it has no jump. Null where it does not depend on it at all. */
  function slope(of: Term, along: 'x' | 'y', done = new Map<Term, Term | null>()): Term | null {
    const before = done.get(of);
    if (before !== undefined) return before;
    const [a, b] = [of.a && slope(of.a, along, done), of.b && slope(of.b, along, done)];
    const by = (factor: Term) => a && multiply(factor, a);
    const sum = (left: Term | null, right: Term | null, sign: 1 | -1 = 1): Term | null => {
      if (!right) return left;
      if (!left) return sign === 1 ? right : subtract(zero, right);
      return sign === 1 ? add(left, right) : subtract(left, right);
    };
    const result = (): Term | null => {
      switch (of.step) {
        case 'x': case 'y': return of.step === along ? one : null;
        case 'add': return sum(a, b);
        case 'subtract': return sum(a, b, -1);
        case 'multiply': return sum(by(of.b!), b && multiply(of.a!, b));
        case 'divide': return sum(a && divide(a, of.b!), b && divide(multiply(of, b), of.b!), -1);
        case 'power': return by(multiply(number(of.value!), power(of.a!, Number(of.value!.over) - 1)));
        case 'root': return a && divide(multiply(of, a), multiply(number(of.value!), of.a!));
        case 'exp': return by(of);
        case 'log': return a && divide(a, of.a!);
        case 'sin': return by(make('cos', of.a));
        case 'cos': return a && subtract(zero, multiply(make('sin', of.a), a));
        case 'atan': return a && divide(a, add(one, power(of.a!, 2)));
        case 'abs': return by(make('side', of.a));
        // Half the sum, and half the difference for or against it.
        case 'min': case 'max': {
          const apart = sum(a, b, -1);
          const half = apart && multiply(multiply(number(fraction(1n, 2n)), make('side', subtract(of.a!, of.b!))), apart);
          const middle = sum(a, b);
          return sum(middle && multiply(number(fraction(1n, 2n)), middle), half, of.step === 'min' ? -1 : 1);
        }
        default: return null;
      }
    };
    const found = result();
    done.set(of, found);
    return found;
  }

  /** The same term with numbers for x and y. If the parts that would leave digits without end cancel, a number comes out. */
  function at(of: Term, x: Fraction, y: Fraction, done = new Map<Term, Term>()): Term {
    let found = done.get(of);
    if (found) return found;
    const [a, b] = [of.a && at(of.a, x, y, done), of.b && at(of.b, x, y, done)];
    switch (of.step) {
      case 'x': found = number(x); break;
      case 'y': found = number(y); break;
      case 'add': found = add(a!, b!); break;
      case 'subtract': found = subtract(a!, b!); break;
      case 'multiply': found = multiply(a!, b!); break;
      case 'divide': found = divide(a!, b!); break;
      case 'power': found = power(a!, Number(of.value!.over)); break;
      case 'root': found = root(a!, Number(of.value!.over)); break;
      // The term may come from elsewhere, and its places are not those of the terms here.
      case 'number': found = number(of.value!); break;
      case 'pi': found = make('pi'); break;
      default: found = apply(of.step, a!, b);
    }
    done.set(of, found);
    return found;
  }

  return { at, called, x: make('x'), y: make('y'), pi: make('pi'), zero, one, number, add, subtract, multiply, divide, power, root, apply, slope };
}
