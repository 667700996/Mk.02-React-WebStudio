/**
 * # Functions that can be relied on
 *
 * JavaScript has a sine, and leaves its last digits to each browser. A proof cannot stand on that. So the functions are worked out here,
 * from sums and products that every processor rounds alike, and each comes with a bound for how far it can be off: a share of the result,
 * and for angles a little more for what is left of π. The bounds are wide on purpose. A picture asks for some ten digits, and sixteen are
 * there.
 *
 * The constants come from the whole numbers of `fixed.ts`, cut into short parts, so that a part times a count of steps is not rounded.
 */

import { fraction } from './fraction.ts';
import { arcTangent, ln2Below, piBelow } from './fixed.ts';
import { floatsAround } from './float.ts';

/** Bits to which the constants are worked out. */
const BITS = 220;
/** What a result can be off by, as a share of it. In truth it is less than a quarter of that. */
export const SHARE = 2 ** -49;
/** What an angle can be off by after its quarter turns are taken away. */
export const LEFT = 2 ** -62;
/** Angles beyond this have a sine between −1 and 1, and that is all that is said of it here. */
export const FARTHEST = 2 ** 29;
/** e to more than this is no number of 64 bits, and to less than this next to nothing. */
export const HIGHEST = 709;
export const LOWEST = -700;

const nearest = (value: bigint) => floatsAround(fraction(value, 1n << BigInt(BITS)))[0];
/** Parts of so many bits, the largest first, and what is left. */
function parts(value: bigint, bits: number, count: number): number[] {
  const found: number[] = [];
  let left = value;
  for (let i = 1; i < count; i++) {
    const cut = BigInt(left.toString(2).length - bits);
    const part = (left >> cut) << cut;
    found.push(nearest(part));
    left -= part;
  }
  return [...found, nearest(left)];
}
const quarter = piBelow(BITS) >> 1n;
export const QUARTER = nearest(quarter);
const [Q1, Q2, Q3, Q4] = parts(quarter, 24, 4);
const [L1, L2] = parts(ln2Below(BITS), 40, 2);
const LN2 = L1 + L2;

/** 2 to every whole power that a float can have with all its digits, by doubling, which is exact. */
const POWERS = new Float64Array(2046);
POWERS[1022] = 1;
for (let n = 1; n <= 1023; n++) POWERS[1022 + n] = POWERS[1021 + n] * 2;
for (let n = 1; n <= 1022; n++) POWERS[1022 - n] = POWERS[1023 - n] / 2;
export const twoTo = (n: number) => POWERS[1022 + n];

const FACTORIALS = Array.from({ length: 20 }, (_, n) => 1 / Array.from({ length: n }, (_, i) => i + 1).reduce((a, b) => a * b, 1));

export function expNear(x: number): number {
  const steps = Math.round(x / LN2);
  const rest = x - steps * L1 - steps * L2;
  let sum = 0;
  for (let n = 14; n > 0; n--) sum = (sum + FACTORIALS[n]) * rest;
  // In two halves, as the power alone can be more than a number can hold.
  const first = Math.trunc(steps / 2);
  return (sum + 1) * twoTo(first) * twoTo(steps - first);
}

/** 2 · artanh, by its series, for a number of at most 0.18. */
function twiceArea(share: number): number {
  const square = share * share;
  let sum = 0;
  for (let n = 23; n > 1; n -= 2) sum = (sum + 1 / n) * square;
  return 2 * share + 2 * share * sum;
}
export function logNear(x: number): number {
  // What is too small to have all its digits is made larger first.
  const lifted = x < twoTo(-1000) ? 60 : 0;
  let size = x * twoTo(lifted);
  let steps = Math.floor(Math.log2(size));
  size /= twoTo(steps);
  if (size > Math.SQRT2) [size, steps] = [size / 2, steps + 1];
  if (size < Math.SQRT1_2) [size, steps] = [size * 2, steps - 1];
  steps -= lifted;
  return steps * L1 + (steps * L2 + twiceArea((size - 1) / (size + 1)));
}

const turnsNear = (x: number) => Math.round(x / QUARTER);
/** The sine of x and of so many quarter turns more, off by a share of itself and by `LEFT`. */
export function sineNear(x: number, quarters: number): number {
  const turns = turnsNear(x);
  const rest = x - turns * Q1 - turns * Q2 - turns * Q3 - turns * Q4;
  const square = rest * rest;
  const place = (((turns + quarters) % 4) + 4) % 4;
  let sum = 0;
  if (place % 2) for (let n = 18; n > 0; n -= 2) sum = (FACTORIALS[n] - sum) * square;
  else for (let n = 17; n > 1; n -= 2) sum = (FACTORIALS[n] - sum) * square;
  const value = place % 2 ? 1 - sum : rest - rest * sum;
  return place >= 2 ? -value : value;
}

/** arctan(k / 8), from which the others are never farther than a tenth. The first is zero, and not only close to it. */
const EIGHTHS = [0, ...Array.from({ length: 8 }, (_, k) => nearest(arcTangent((BigInt(k + 1) << BigInt(BITS)) / 8n, BITS).low!))];
export function arcNear(x: number): number {
  if (x < 0) return -arcNear(-x);
  if (x > 1) return QUARTER - arcNear(1 / x);
  // A small angle would lose digits as the difference of two larger ones.
  const place = x < 0.1 ? 0 : Math.round(x * 8);
  const slope = (x - place / 8) / (1 + (x * place) / 8);
  const square = slope * slope;
  let sum = 0;
  for (let n = 15; n > 1; n -= 2) sum = (1 / n - sum) * square;
  return EIGHTHS[place] + (slope - slope * sum);
}
