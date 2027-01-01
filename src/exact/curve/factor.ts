/**
 * # Taking a polynomial apart
 *
 * Every polynomial in whole numbers is a product of such that cannot be split any further, and there is only one way to do it. An exact
 * number is known by the one that it is a root of, so this is where its name comes from.
 *
 * The way there leads through three worlds. Counted round a prime, the factors are easy to find ([`modular.ts`](modular.ts)). They are
 * then made right for the square of the prime, its fourth power and so on, until the circle is so large that no number of a true factor
 * can have gone round it. What was one factor may have fallen into several by then, so products of them are tried, the short ones first.
 * Only what divides without a rest counts, so a mistake on the way could cost a factor but never invent one.
 */

import { createModular, type Modular, type Small } from './modular.ts';
import { byTimes, degree, front, minus, plus, primitive, quotient, scaled, slopeOf, times, trimmed, type Poly } from './poly.ts';

export type Factor = { poly: Poly; /** How often it occurs. */ times: number };

/** Primes that are tried, for the one with the fewest factors. */
const PRIMES = 5;
/** So many products of factors are tried. Beyond this it would take too long. */
const MOST = 400_000;

/** A polynomial that would take too long. */
export class TooHard extends Error {}

function* primesFrom(start: number): Generator<number> {
  for (let n = start | 1; ; n += 2) {
    let isPrime = true;
    for (let by = 3; by * by <= n && isPrime; by += 2) isPrime = n % by > 0;
    if (isPrime) yield n;
  }
}

const within = (p: Poly, m: bigint): Poly => trimmed(p.map((n) => ((n % m) + m) % m));
/** The same with numbers on both sides of zero. */
const around = (p: Poly, m: bigint): Poly => within(p, m).map((n) => (2n * n > m ? n - m : n));

/** Quotient and rest for a divisor with a one in front, counted round m. */
function divide(a: Poly, by: Poly, m: bigint): [Poly, Poly] {
  const rest = [...within(a, m)];
  const found = new Array<bigint>(Math.max(0, rest.length - degree(by))).fill(0n);
  for (let at = found.length - 1; at >= 0; at--) {
    const factor = (found[at] = rest[at + degree(by)] % m);
    if (factor) for (let i = 0; i < by.length; i++) rest[at + i] = (rest[at + i] - factor * by[i]) % m;
  }
  return [within(found, m), within(rest, m)];
}

/** Factors that are right around p, made right around a power of it that is at least `size`. */
function lifted(whole: Poly, factors: readonly Small[], p: number, size: bigint, field: Modular): Poly[] {
  if (factors.length === 1) return [whole];
  const half = factors.length >> 1;
  const product = (some: readonly Small[]) => some.reduce(field.times, [1]);
  const [first, second] = [field.times(product(factors.slice(0, half)), field.read([front(whole)])), product(factors.slice(half))];
  const large = (small: Small): Poly => small.map(BigInt);
  let [g, h, s, t]: Poly[] = [first, second, ...field.toOne(first, second)].map(large);
  for (let m = BigInt(p); m < size; ) {
    m *= m;
    // What is still wrong is shared out between the two factors, and then between the two that make one of them.
    const wrong = within(minus(whole, times(g, h)), m);
    const [by, left] = divide(times(s, wrong), h, m);
    [g, h] = [within(plus(g, plus(times(t, wrong), times(by, g))), m), within(plus(h, left), m)];
    const over = within(minus(plus(times(s, g), times(t, h)), [1n]), m);
    const [more, less] = divide(times(s, over), h, m);
    [s, t] = [within(minus(s, less), m), within(minus(t, plus(times(t, over), times(more, g))), m)];
  }
  return [...lifted(g, factors.slice(0, half), p, size, field), ...lifted(h, factors.slice(half), p, size, field)];
}

/** All ways to take so many out of a row, each as a list of places. */
function* choices(count: number, of: number, from = 0): Generator<number[]> {
  if (!count) return yield [];
  for (let first = from; first <= of - count; first++) for (const rest of choices(count - 1, of, first + 1)) yield [first, ...rest];
}

/** The factors of a polynomial in smallest numbers that has none of them twice. */
function apart(whole: Poly): Poly[] {
  if (degree(whole) < 2) return [whole];
  let best: { p: number; field: Modular; factors: Small[] } | null = null;
  let tried = 0;
  for (const p of primesFrom(1009)) {
    const field = createModular(p);
    const small = field.read(whole);
    if (small.length < whole.length || field.shared(small, field.read(slopeOf(whole))).length > 1) continue;
    const factors = field.factorsOf(small);
    if (factors.length === 1) return [whole];
    if (!best || factors.length < best.factors.length) best = { p, field, factors };
    if (++tried === PRIMES) break;
  }
  const { p, field, factors } = best!;
  // No number in a factor is larger than this, after Mignotte. It is then multiplied by what stands in front.
  const size = whole.reduce((sum, n) => sum + (n < 0n ? -n : n), 0n) * 2n ** BigInt(whole.length) * front(whole) * 2n;
  let m = BigInt(p);
  while (m < size) m *= m;
  let parts = lifted(whole, factors, p, size, field).map((part) => divided(part, m));
  const found: Poly[] = [];
  let left = whole;
  let tries = 0;
  for (let count = 1; 2 * count <= parts.length; ) {
    const before = parts.length;
    for (const places of choices(count, parts.length)) {
      if (++tries > MOST) throw new TooHard();
      const first = around([places.reduce((product, i) => (product * parts[i][0]) % m, front(left))], m)[0] ?? 0n;
      if (first ? (front(left) * left[0]) % first : left[0]) continue;
      const product = around(places.reduce<Poly>((product, i) => within(times(product, parts[i]), m), [front(left)]), m);
      const factor = primitive(product);
      const rest = quotient(left, factor);
      if (!rest) continue;
      found.push(factor);
      left = rest;
      parts = parts.filter((_, i) => !places.includes(i));
      break;
    }
    if (parts.length === before) count++;
  }
  return [...found, left];
}

/** With a one in front, counted round m. */
function divided(p: Poly, m: bigint): Poly {
  let [a, b, x, y] = [m, ((front(p) % m) + m) % m, 0n, 1n];
  while (b) [a, b, x, y] = [b, a % b, y, x - (a / b) * y];
  return within(scaled(p, x), m);
}

/** The factors of a polynomial, in smallest numbers and with one above zero in front. What all its numbers share is left out. */
export const factorsOf = (p: Poly): Factor[] =>
  byTimes(p).flatMap((part, i) => (degree(part) > 0 ? apart(part).map((poly) => ({ poly, times: i + 1 })) : []));
