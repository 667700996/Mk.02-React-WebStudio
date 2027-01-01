/**
 * # Hidden squares
 *
 * `x² + y² − 2xy` is the square of `x − y`. It is zero on a line and above zero on either side of it, so no change of sign gives the line
 * away, and bounds never quite reach zero. The square itself has to be found, and then the question is one about its root, which does
 * change its sign.
 *
 * A root is taken as people take one on paper. The first part of it is the root of the first summand, and each further one is what is
 * still missing, over twice the first.
 */

import { compare, fraction, isWithin, minus, ONE, over, plus, times, ZERO, type Fraction } from '../numbers/fraction.ts';
import type { Term, Terms } from './terms.ts';

/** Factors of the powers of x and y, by the two exponents. The first is the highest in x, then in y. */
type Polynomial = Map<number, Fraction>;

/** Exponents are kept as one number, and so that they add up as such. */
const WIDE = 1024;
const keyOf = (x: number, y: number) => x * WIDE + y;
/** A longer one would take too long to be worth it. */
const LONGEST = 120;
const TWO = fraction(2n);

const first = (sum: Polynomial) => Math.max(...sum.keys());

/** Adds a product of two, or takes it away, and leaves nothing that has become zero. */
function gather(into: Polynomial, a: Polynomial, b: Polynomial, sign: Fraction = ONE): Polynomial {
  for (const [one, factor] of a) {
    for (const [other, by] of b) {
      const sum = plus(into.get(one + other) ?? ZERO, times(sign, times(factor, by)));
      if (sum.over) into.set(one + other, sum);
      else into.delete(one + other);
    }
  }
  return into;
}

/** A term with all brackets multiplied out, or null where it is made of more than sums and products of x, y and numbers. */
function polynomialOf(term: Term): Polynomial | null {
  const { step, a, b, value } = term;
  const one: Polynomial = new Map([[0, ONE]]);
  switch (step) {
    case 'number': return value!.over ? new Map([[0, value!]]) : new Map();
    case 'x': return new Map([[keyOf(1, 0), ONE]]);
    case 'y': return new Map([[keyOf(0, 1), ONE]]);
    case 'add': case 'subtract': case 'multiply': {
      const [left, right] = [polynomialOf(a!), polynomialOf(b!)];
      if (!left || !right || left.size * right.size > LONGEST * LONGEST) return null;
      const all = step === 'multiply' ? gather(new Map(), left, right) : gather(new Map(left), right, one, fraction(step === 'add' ? 1n : -1n));
      return all.size > LONGEST ? null : all;
    }
    case 'power': {
      const base = polynomialOf(a!);
      const n = Number(value!.over);
      // Neither exponent may run into the other.
      if (!base || n < 0 || [...base.values()].some((factor) => !isWithin(factor, n)) || [...base.keys()].some((key) => (key % WIDE) * n >= WIDE || Math.floor(key / WIDE) * n >= WIDE)) return null;
      let all = one;
      for (let i = 0; i < n; i++) {
        all = gather(new Map(), all, base);
        if (all.size > LONGEST) return null;
      }
      return all;
    }
    default: return null;
  }
}

/** The root of a sum that is a square of another, beginning with one times the first power, or null. */
function rootOf(square: Polynomial): Polynomial | null {
  const lead = first(square);
  const [x, y] = [Math.floor(lead / WIDE), lead % WIDE];
  if (x % 2 || y % 2) return null;
  const half = lead / 2;
  const root: Polynomial = new Map([[half, ONE]]);
  const left = gather(new Map(square), root, root, fraction(-1n));
  while (left.size) {
    const next = first(left) - half;
    // What is missing has to be a power of its own, and a smaller one than all that is there.
    if (next < 0 || next >= Math.min(...root.keys()) || first(left) % WIDE < half % WIDE) return null;
    const part: Polynomial = new Map([[next, over(left.get(first(left))!, TWO)]]);
    gather(left, root, part, fraction(-2n));
    gather(left, part, part, fraction(-1n));
    root.set(next, part.get(next)!);
  }
  return root;
}

function termOf(sum: Polynomial, terms: Terms): Term {
  return [...sum].sort(([a], [b]) => b - a).reduce((all, [key, factor]) => {
    const power = terms.multiply(terms.power(terms.x, Math.floor(key / WIDE)), terms.power(terms.y, key % WIDE));
    const isBelow = compare(factor, ZERO) < 0;
    const part = terms.multiply(terms.number(isBelow ? minus(ZERO, factor) : factor), power);
    return isBelow ? terms.subtract(all, part) : terms.add(all, part);
  }, terms.zero);
}

/** What a term is the square of, if it is so many times a square. */
export function squareIn(term: Term, terms: Terms): { root: Term; isAbove: boolean } | null {
  const sum = polynomialOf(term);
  if (!sum || sum.size < 2) return null;
  const factor = sum.get(first(sum))!;
  const root = rootOf(gather(new Map(), sum, new Map([[0, over(ONE, factor)]])));
  return root && { root: termOf(root, terms), isAbove: factor.over > 0n };
}
