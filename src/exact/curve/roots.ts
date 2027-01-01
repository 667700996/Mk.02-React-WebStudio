/**
 * # Numbers that are roots
 *
 * √2 has no last digit, but it can be named without a loss: it is the root of x² − 2 that lies between 1 and 2. Any root of a polynomial
 * in whole numbers can be held like this, with a pair of ends that has no other root in it. More digits are only a matter of asking
 * again, and two such numbers are the same if they are the same root of the same polynomial. No digit has to be compared for that.
 *
 * The ends come from a rule of Descartes. Read from one power to the next, the numbers of a polynomial change their sign at least as
 * often as it has roots above zero. One change means one root, and none means none. Where there are more, the stretch is halved, and each
 * half is spread out until it reaches from zero to infinity again.
 */

import { compare, fraction, leading, minus, plus, type Fraction } from '../numbers/fraction.ts';
import { factorsOf } from './factor.ts';
import { degree, front, quotient, signOf, valueAt, type Poly } from './poly.ts';

/** The root with this number, counted from the left, of a polynomial that cannot be split. */
export type Root = {
  readonly poly: Poly;
  readonly index: number;
  /** It lies between `low` and `low + 1`, in units of 2^−power, and is neither. If it is a fraction, `exact` tells it. */
  low: bigint;
  power: number;
  readonly exact: Fraction | null;
};

const unit = (low: bigint, power: number): Fraction => (power < 0 ? fraction(low << BigInt(-power)) : fraction(low, 1n << BigInt(power)));
export const lowOf = (root: Root) => root.exact ?? unit(root.low, root.power);
export const highOf = (root: Root) => root.exact ?? unit(root.low + 1n, root.power);

/** What becomes of a polynomial if x + 1, or x and another number, takes the place of x. */
function moved(p: Poly, by = 1n): Poly {
  const numbers = [...p];
  for (let i = 0; i < numbers.length; i++) for (let j = numbers.length - 2; j >= i; j--) numbers[j] += by === 1n ? numbers[j + 1] : by * numbers[j + 1];
  return numbers;
}
function changes(p: Poly): number {
  let [count, last] = [0, 0];
  for (const n of p) {
    const sign = signOf(n);
    if (sign && last && sign !== last) count++;
    last = sign || last;
  }
  return count;
}

/** A power of two that no root is as large as. After Cauchy it is enough to look at the largest number and the one in front. */
function reachOf(p: Poly): number {
  const [size, first] = [p.reduce((most, n) => (n < 0n ? (-n > most ? -n : most) : n > most ? n : most), 0n), front(p)];
  return (size / (first < 0n ? -first : first) + 2n).toString(2).length;
}

/** How many roots lie between two fractions that are none, or beyond one where there is no other. None may occur twice. */
export function rootsWithin(p: Poly, low: Fraction | null, high: Fraction | null): number {
  if (degree(p) < 1) return 0;
  const reach = 1n << BigInt(reachOf(p));
  const [from, to] = [low ?? fraction(-reach), high ?? fraction(reach)];
  if (compare(from, to) >= 0) return 0;
  // Seen so that the stretch goes from zero to one.
  const width = minus(to, from);
  const under = from.under * width.under;
  const start = moved(p.map((n, i) => n * under ** BigInt(degree(p) - i)), from.over * width.under).map((n, i) => n * (width.over * from.under) ** BigInt(i));
  let count = 0;
  for (const waiting: Poly[] = [start]; waiting.length; ) {
    const p = waiting.pop()!;
    const most = changes(moved([...p].reverse()));
    if (most < 2) {
      count += most;
      continue;
    }
    const left = p.map((n, i) => n << BigInt(degree(p) - i));
    const right = moved(left);
    if (!right[0]) count++;
    waiting.push(left, right);
  }
  return count;
}

/** Stretches with one root each, all above zero, of a polynomial that cannot be split and is longer than a line. */
function above(p: Poly): { low: bigint; power: number }[] {
  const reach = reachOf(p);
  const found: { low: bigint; power: number }[] = [];
  const waiting = [{ p: p.map((n, i) => n << BigInt(reach * i)) as Poly, low: 0n, power: -reach }];
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    const { p, low, power } = next;
    const count = changes(moved([...p].reverse()));
    if (count === 1) found.push({ low, power });
    if (count < 2) continue;
    // No root lies right in the middle, or the polynomial could be split there.
    const left = p.map((n, i) => n << BigInt(degree(p) - i));
    waiting.push({ p: moved(left), low: 2n * low + 1n, power: power + 1 }, { p: left, low: 2n * low, power: power + 1 });
  }
  return found;
}

/** The roots of a polynomial that cannot be split, from left to right. */
export function rootsOf(poly: Poly): Root[] {
  if (degree(poly) === 1) return [{ poly, index: 0, low: 0n, power: 0, exact: fraction(-poly[0], poly[1]) }];
  const below = above(poly.map((n, i) => (i % 2 ? -n : n))).map(({ low, power }) => ({ low: -low - 1n, power }));
  return [...below.reverse(), ...above(poly)].map((place, index) => ({ poly, index, exact: null, ...place }));
}

/** Halves the stretch of a root until it is no wider than 2^−power. */
export function narrow(root: Root, power: number) {
  if (root.exact) return;
  const before = signOf(valueAt(root.poly, unit(root.low, root.power)));
  while (root.power < power) {
    const middle = 2n * root.low + 1n;
    root.power++;
    root.low = signOf(valueAt(root.poly, unit(middle, root.power))) === before ? middle : middle - 1n;
  }
}

/** A stretch around a root, narrower with every step, whose ends are fractions and not the root itself. */
export function around(root: Root, step: number): readonly [Fraction, Fraction] {
  if (root.exact) {
    const aside = fraction(1n, 1n << BigInt(step));
    return [minus(root.exact, aside), plus(root.exact, aside)];
  }
  narrow(root, step);
  return [lowOf(root), highOf(root)];
}

/** Negative, zero or positive, as the first is less than, the same as or more than the second. */
export function order(a: Root, b: Root): number {
  if (a.poly.length === b.poly.length && a.poly.every((n, i) => n === b.poly[i])) return a.index - b.index;
  for (;;) {
    if (compare(highOf(a), lowOf(b)) <= 0) return -1;
    if (compare(highOf(b), lowOf(a)) <= 0) return 1;
    for (const root of [a, b]) narrow(root, root.power + 4);
  }
}

/** Every root of a polynomial once, from left to right, each with the factor that is its name. */
export function numbersIn(p: Poly): Root[] {
  return factorsOf(p).flatMap(({ poly }) => rootsOf(poly)).sort(order);
}

/** The first digits, so many of them behind the point. */
export function digits(root: Root, places: number): string {
  if (root.exact) return leading(root.exact, places);
  for (let power = Math.max(root.power, Math.ceil(places * 3.33) + 4); ; power += 8) {
    narrow(root, power);
    const [low, high] = [leading(lowOf(root), places), leading(highOf(root), places)];
    if (low === high) return low;
  }
}

export const isRootOf = (root: Root, p: Poly) => quotient(p, root.poly) !== null;
