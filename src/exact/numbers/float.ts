/**
 * # Rounding outwards
 *
 * The processor gives the nearest of its numbers to a result, on either side of it. For a lower end the number has to be below, for an
 * upper end above. Going one step further than the processor did is always enough, and where a sum came out exactly, which can be asked
 * cheaply, there is no need to go anywhere.
 *
 * An end can be infinite. That does not mean that the number is: only that nothing is known on that side.
 */

import { compare, fractionOf, type Fraction } from './fraction.ts';

const STEP = Number.EPSILON;
const LEAST = Number.MIN_VALUE;
const MOST = Number.MAX_VALUE;

/** A number beyond the next one up, and beyond the next one down. */
export const up = (x: number) => (x === -Infinity ? -MOST : x + (Math.abs(x) * STEP + LEAST));
export const down = (x: number) => (x === Infinity ? MOST : x - (Math.abs(x) * STEP + LEAST));

/** What the nearest number is away from the true sum. The difference is itself a number that the processor has. */
function missed(a: number, b: number, sum: number): number {
  const part = sum - a;
  return a - (sum - part) + (b - part);
}
export function addUp(a: number, b: number): number {
  const sum = a + b;
  return missed(a, b, sum) <= 0 ? sum : up(sum);
}
export function addDown(a: number, b: number): number {
  const sum = a + b;
  return missed(a, b, sum) >= 0 ? sum : down(sum);
}

// A product of zero is exact if one of its factors is zero. If not, it was too small, and its sign is known.
export function timesUp(a: number, b: number): number {
  const product = a * b;
  if (a === 0 || b === 0) return 0;
  return product === 0 && a < 0 !== b < 0 ? 0 : up(product);
}
export function timesDown(a: number, b: number): number {
  const product = a * b;
  if (a === 0 || b === 0) return 0;
  return product === 0 && a < 0 === b < 0 ? 0 : down(product);
}
export function overUp(a: number, b: number): number {
  const share = a / b;
  if (a === 0) return 0;
  return share === 0 && a < 0 !== b < 0 ? 0 : up(share);
}
export function overDown(a: number, b: number): number {
  const share = a / b;
  if (a === 0) return 0;
  return share === 0 && a < 0 === b < 0 ? 0 : down(share);
}

/** A number of zero or more, times itself so many times. */
export function powerUp(x: number, n: number): number {
  let [result, square] = [1, x];
  for (let left = n; left; left = Math.floor(left / 2)) {
    if (left % 2) result = result === 1 ? square : timesUp(result, square);
    if (left > 1) square = timesUp(square, square);
  }
  return result;
}
export function powerDown(x: number, n: number): number {
  let [result, square] = [1, x];
  for (let left = n; left; left = Math.floor(left / 2)) {
    if (left % 2) result = result === 1 ? square : timesDown(result, square);
    if (left > 1) square = timesDown(square, square);
  }
  return result;
}

/** Below this, squares have lost digits, and no root is looked for. */
const FEEBLE = 1e-290;
/** The n-th root of a number of zero or more. However good the first guess is, its power tells on which side it lies. */
export function rootUp(x: number, n: number): number {
  if (x === 0 || x === Infinity) return x;
  if (x < FEEBLE) return rootUp(FEEBLE, n);
  let root = n === 2 ? Math.sqrt(x) : x ** (1 / n);
  while (powerDown(root, n) < x) root = up(root);
  return root;
}
export function rootDown(x: number, n: number): number {
  if (x < FEEBLE) return 0;
  if (x === Infinity) return 1;
  let root = n === 2 ? Math.sqrt(x) : x ** (1 / n);
  while (powerUp(root, n) > x) root = down(root);
  return root;
}

/** The closest numbers on both sides of a fraction, or twice the same if it is one of them. */
export function floatsAround(value: Fraction): [low: number, high: number] {
  // Both parts are shortened to what a float can hold. What that costs is made good below.
  const [spareOver, spareUnder] = [value.over, value.under].map((part) => Math.max(0, part.toString(2).length - 64));
  const power = spareOver - spareUnder;
  const first = Math.trunc(power / 2);
  let near = (Number(value.over >> BigInt(spareOver)) / Number(value.under >> BigInt(spareUnder))) * 2 ** first * 2 ** (power - first);
  if (!Number.isFinite(near)) near = value.over < 0n ? -MOST : MOST;
  let [low, high] = [near, near];
  while (low > -Infinity && compare(fractionOf(low), value) > 0) low = down(low);
  while (high < Infinity && compare(fractionOf(high), value) < 0) high = up(high);
  return [low, high];
}
