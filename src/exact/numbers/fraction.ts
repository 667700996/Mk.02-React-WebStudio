/**
 * # Fractions
 *
 * Numbers that a formula names, such as 0.1 or 2/3, kept as they were written. No binary number is 0.1, so a picture that began with the
 * nearest one would already be the picture of another formula.
 */

export type Fraction = { readonly over: bigint; readonly under: bigint };

/** The bits that a whole number takes, up to three too many. */
export const lengthOf = (n: bigint) => (n < 0n ? -n : n).toString(16).length * 4;

/** From here on the leading digits of two numbers decide several steps at once. */
const LONG = 1n << 96n;
const LEADING = 48;

/**
 * The largest number that divides both, never below zero. Euclid's way takes a long division for every step. After Lehmer the first
 * digits of long numbers are enough to know the next dozen or two, and those are then taken together.
 */
export function common(a: bigint, b: bigint): bigint {
  [a, b] = [a < 0n ? -a : a, b < 0n ? -b : b];
  if (a < b) [a, b] = [b, a];
  while (b > LONG) {
    const rest = BigInt(lengthOf(a) - LEADING);
    let [x, y] = [Number(a >> rest), Number(b >> rest)];
    let [aToA, bToA, aToB, bToB] = [1, 0, 0, 1];
    while (y + aToB && y + bToB) {
      // What was cut off could change the quotient. As long as it does not, the step is certain.
      const by = Math.floor((x + aToA) / (y + aToB));
      if (by !== Math.floor((x + bToA) / (y + bToB))) break;
      [x, y, aToA, bToA, aToB, bToB] = [y, x - by * y, aToB, bToB, aToA - by * aToB, bToA - by * bToB];
    }
    [a, b] = bToA ? [BigInt(aToA) * a + BigInt(bToA) * b, BigInt(aToB) * a + BigInt(bToB) * b] : [b, a % b];
  }
  while (b) [a, b] = [b, a % b];
  return a;
}

/** In lowest terms, with the sign above. */
export function fraction(over: bigint, under = 1n): Fraction {
  const by = common(over, under) * (under < 0n ? -1n : 1n);
  return { over: over / by, under: under / by };
}

export const ZERO = fraction(0n);
export const ONE = fraction(1n);

export const plus = (a: Fraction, b: Fraction) => fraction(a.over * b.under + b.over * a.under, a.under * b.under);
export const minus = (a: Fraction, b: Fraction) => fraction(a.over * b.under - b.over * a.under, a.under * b.under);
export const times = (a: Fraction, b: Fraction) => fraction(a.over * b.over, a.under * b.under);
export const over = (a: Fraction, b: Fraction) => fraction(a.over * b.under, a.under * b.over);
export const raised = (a: Fraction, n: number): Fraction => (n < 0 ? over(ONE, raised(a, -n)) : fraction(a.over ** BigInt(n), a.under ** BigInt(n)));
/** Bits of a power that is still worked out. A few letters, such as (9^1000)^1000, can ask for more than any memory holds. */
const LARGEST = 8192;
/** Whether the n-th power is short enough to be written down. */
export function isWithin({ over: up, under }: Fraction, n: number | bigint): boolean {
  const larger = [up < 0n ? -up : up, under].reduce((a, b) => (a > b ? a : b));
  return larger === 1n || BigInt(larger.toString(2).length) * BigInt(n < 0 ? -n : n) <= LARGEST;
}
/** Negative, zero or positive, as the first number is less than, the same as or more than the second. */
export const compare = (a: Fraction, b: Fraction): number => Number(a.over * b.under - b.over * a.under);

export function readDecimal(text: string): Fraction {
  const [whole, rest = ''] = text.split('.');
  return fraction(BigInt(whole + rest || '0'), 10n ** BigInt(rest.length));
}

const RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** A whole number as it stands above the line. */
export const superscript = (n: number | bigint): string => [...String(n)].map((digit) => (digit === '-' ? '⁻' : RAISED[Number(digit)])).join('');
/** The digits of a whole number above the line, or -1 for any other letter. */
export const readSuperscript = (letter: string): number => RAISED.indexOf(letter);

const pointed = (size: bigint, places: number, isBelow: boolean) => {
  const digits = String(size).padStart(places + 1, '0');
  return `${isBelow ? '−' : ''}${places ? `${digits.slice(0, -places)}.${digits.slice(-places)}` : digits}`;
};
/** A fraction with so many digits behind the point, the last of them rounded. */
export function decimal({ over: up, under }: Fraction, places: number): string {
  const size = (2n * (up < 0n ? -up : up) * 10n ** BigInt(places) + under) / (2n * under);
  return pointed(size, places, up < 0n && size > 0n);
}
/** The first digits of a fraction, as they stand in it. More may follow. */
export const leading = ({ over: up, under }: Fraction, places: number) => pointed(((up < 0n ? -up : up) * 10n ** BigInt(places)) / under, places, up < 0n);

const cell = new DataView(new ArrayBuffer(8));
/** A 64-bit float is itself a fraction. */
export function fractionOf(value: number): Fraction {
  cell.setFloat64(0, value);
  const bits = cell.getBigUint64(0);
  const field = Number((bits >> 52n) & 2047n);
  const digits = (bits & ((1n << 52n) - 1n)) | (field ? 1n << 52n : 0n);
  const power = Math.max(field, 1) - 1075;
  const size = value < 0 ? -digits : digits;
  return power < 0 ? fraction(size, 1n << BigInt(-power)) : fraction(size << BigInt(power));
}
