/**
 * # Polynomials in one letter
 *
 * A list of whole numbers, that of the lowest power first. Whole numbers are enough: a fraction in front of a polynomial moves none of
 * its roots, so it is multiplied away at the start, and from then on nothing is rounded.
 *
 * Most of the work is division. Where a division would leave fractions, the dividend is first multiplied by what stands in front of the
 * divisor, and what all numbers of the rest have in common is taken out again. So the numbers stay about as long as the answer needs them
 * to be.
 */

import { common, type Fraction } from '../numbers/fraction.ts';

/** The number before the n-th power stands at place n. The last one is never zero, and nought itself is an empty list. */
export type Poly = readonly bigint[];

export const trimmed = (numbers: bigint[]): Poly => {
  while (numbers.length && !numbers[numbers.length - 1]) numbers.pop();
  return numbers;
};
export const degree = (p: Poly) => p.length - 1;
export const front = (p: Poly) => p[p.length - 1] ?? 0n;

const joined = (a: Poly, b: Poly, sign: bigint): Poly => trimmed(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? 0n) + sign * (b[i] ?? 0n)));
export const plus = (a: Poly, b: Poly) => joined(a, b, 1n);
export const minus = (a: Poly, b: Poly) => joined(a, b, -1n);
export const scaled = (p: Poly, by: bigint): Poly => (by ? p.map((n) => n * by) : []);
export function times(a: Poly, b: Poly): Poly {
  if (!a.length || !b.length) return [];
  const product = new Array<bigint>(a.length + b.length - 1).fill(0n);
  for (let i = 0; i < a.length; i++) if (a[i]) for (let j = 0; j < b.length; j++) product[i + j] += a[i] * b[j];
  return product;
}
export const slopeOf = (p: Poly): Poly => p.slice(1).map((n, i) => n * BigInt(i + 1));

/** What all numbers of a polynomial have in common, with the sign of the first power's. */
export const contentOf = (p: Poly) => p.reduce(common, 0n) * (front(p) < 0n ? -1n : 1n);
/** The same roots in the smallest whole numbers, with one above zero in front. */
export const primitive = (p: Poly): Poly => {
  const content = contentOf(p);
  return content === 1n || !content ? p : p.map((n) => n / content);
};

/** The quotient if one divides the other in whole numbers, or null. */
export function quotient(a: Poly, b: Poly): Poly | null {
  const rest = [...a];
  const found = new Array<bigint>(Math.max(0, a.length - b.length + 1)).fill(0n);
  for (let at = found.length - 1; at >= 0; at--) {
    const top = rest[at + b.length - 1];
    if (top % front(b)) return null;
    const by = (found[at] = top / front(b));
    if (by) for (let i = 0; i < b.length; i++) rest[at + i] -= by * b[i];
  }
  return rest.some(Boolean) ? null : trimmed(found);
}

/** What is left of a times a power of the number before b, with its sign the right way round. */
export function remainder(a: Poly, b: Poly): Poly {
  let rest = a;
  const by = front(b);
  const size = by < 0n ? -by : by;
  while (rest.length >= b.length) {
    const top = by < 0n ? -front(rest) : front(rest);
    const at = rest.length - b.length;
    rest = trimmed(rest.map((n, i) => n * size - (i >= at ? top * b[i - at] : 0n)));
  }
  return rest;
}

export function shared(a: Poly, b: Poly): Poly {
  let [one, other] = [primitive(a), primitive(b)];
  while (other.length) [one, other] = [other, primitive(remainder(one, other))];
  return primitive(one);
}

/** Splits a polynomial by how often each root occurs: the first part has those that occur once, and so on. */
export function byTimes(p: Poly): Poly[] {
  const parts: Poly[] = [];
  const whole = primitive(p);
  const slope = slopeOf(whole);
  const twice = shared(whole, slope);
  let left = quotient(whole, twice)!;
  let grown = quotient(slope, twice)!;
  while (degree(left) > 0) {
    const apart = minus(grown, slopeOf(left));
    const part = shared(left, apart);
    parts.push(part);
    [left, grown] = [quotient(left, part)!, quotient(apart, part)!];
  }
  return parts;
}

/** The value at a fraction, times its lower part as often as the degree says. Its sign is that of the value. */
export function valueAt(p: Poly, { over, under }: Fraction): bigint {
  let [value, power] = [0n, 1n];
  for (let i = p.length - 1; i >= 0; i--) {
    value = value * over + p[i] * power;
    power *= under;
  }
  return value;
}

export const signOf = (n: bigint) => (n < 0n ? -1 : n ? 1 : 0);
