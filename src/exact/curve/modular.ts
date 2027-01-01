/**
 * # Polynomials where counting goes round
 *
 * If numbers are counted round a circle of p places, with p a prime, every number but zero can be divided by, and a polynomial falls
 * apart into factors in a way that is quickly found. Whoever knows these factors knows a great deal about the ones in whole numbers,
 * because those can only be made of them.
 *
 * All elements of the field with pᵈ members are roots of x^(pᵈ) − x. What a polynomial shares with that is the product of its factors of
 * degree d. Such a product is then split by chance: of all numbers but zero half have a square root, and two factors rarely agree on
 * whether a random one does.
 */

import { mulberry32 } from '../../lib/property.ts';
import type { Poly } from './poly.ts';

/** Numbers from 0 to p − 1, the lowest power first, the last never zero. */
export type Small = readonly number[];

export type Modular = ReturnType<typeof createModular>;

/** For a prime below 2²⁶, so that no product of two numbers needs more digits than a float has. */
export function createModular(p: number) {
  const random = mulberry32(p);
  const trimmed = (numbers: number[]): Small => {
    while (numbers.length && !numbers[numbers.length - 1]) numbers.pop();
    return numbers;
  };
  const round = (n: number) => ((n % p) + p) % p;
  const read = (poly: Poly): Small => trimmed(poly.map((n) => round(Number(n % BigInt(p)))));

  function inverse(n: number): number {
    let [a, b, x, y] = [p, n, 0, 1];
    while (b) {
      const by = Math.floor(a / b);
      [a, b, x, y] = [b, a - by * b, y, x - by * y];
    }
    return round(x);
  }

  function times(a: Small, b: Small): Small {
    if (!a.length || !b.length) return [];
    const product = new Array<number>(a.length + b.length - 1).fill(0);
    for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) product[i + j] = (product[i + j] + a[i] * b[j]) % p;
    return product;
  }
  const minus = (a: Small, b: Small): Small => trimmed(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => round((a[i] ?? 0) - (b[i] ?? 0))));

  function divide(a: Small, b: Small): [quotient: Small, rest: Small] {
    const rest = [...a];
    const by = inverse(b[b.length - 1]);
    const found = new Array<number>(Math.max(0, a.length - b.length + 1)).fill(0);
    for (let at = found.length - 1; at >= 0; at--) {
      const factor = (found[at] = (rest[at + b.length - 1] * by) % p);
      if (factor) for (let i = 0; i < b.length; i++) rest[at + i] = round(rest[at + i] - factor * b[i]);
    }
    return [trimmed(found), trimmed(rest)];
  }
  const rest = (a: Small, b: Small) => divide(a, b)[1];
  const monic = (a: Small): Small => (a.length ? times(a, [inverse(a[a.length - 1])]) : a);
  const shared = (a: Small, b: Small): Small => (b.length ? shared(b, rest(a, b)) : monic(a));

  /** What two polynomials without a common factor have to be multiplied by to add up to one. */
  function toOne(a: Small, b: Small): [Small, Small] {
    let [one, other, s, t, u, v]: Small[] = [a, b, [1], [], [], [1]];
    while (other.length) {
      const [by, left] = divide(one, other);
      [one, other, s, t, u, v] = [other, left, u, v, minus(s, times(by, u)), minus(t, times(by, v))];
    }
    const scale = [inverse(one[0])];
    return [times(s, scale), times(t, scale)];
  }

  function raised(a: Small, power: bigint, within: Small): Small {
    let result: Small = [1];
    for (const bit of power.toString(2)) {
      result = rest(times(result, result), within);
      if (bit === '1') result = rest(times(result, a), within);
    }
    return result;
  }

  /** Splits a product of factors that all have the degree `d`. */
  function split(product: Small, d: number): Small[] {
    if (product.length - 1 === d) return [product];
    for (;;) {
      const one = trimmed(Array.from({ length: product.length - 1 }, () => Math.floor(random() * p)));
      const half = minus(raised(one, (BigInt(p) ** BigInt(d) - 1n) / 2n, product), [1]);
      const part = shared(product, half);
      if (part.length > 1 && part.length < product.length) return [...split(part, d), ...split(monic(divide(product, part)[0]), d)];
    }
  }

  /** The factors of a polynomial that has none of them twice, each with a one in front. */
  function factorsOf(poly: Small): Small[] {
    const found: Small[] = [];
    let left = monic(poly);
    let power: Small = [0, 1];
    for (let d = 1; 2 * d < left.length; d++) {
      power = raised(power, BigInt(p), left);
      const part = shared(left, minus(power, [0, 1]));
      if (part.length < 2) continue;
      found.push(...split(part, d));
      left = divide(left, part)[0];
      power = rest(power, left);
    }
    return left.length > 1 ? [...found, left] : found;
  }

  return { read, times, shared, toOne, factorsOf };
}
