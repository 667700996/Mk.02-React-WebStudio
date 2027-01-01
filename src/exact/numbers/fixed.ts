/**
 * # Whole numbers for real ones
 *
 * A real number is held between two whole numbers of 2⁻ᵖ, for as many bits p as one likes. Sums are exact, products and quotients are
 * rounded down for the lower end and up for the upper one, and so the number never gets out. Nothing here rests on how a processor
 * rounds, as there is not one float in it.
 *
 * The functions come from their series. Each is worked out with `SPARE` more bits than are asked for. A series of a few hundred terms,
 * each cut off below its last bit, is wrong by far less than `SLACK` of those, and that is added on either side in the end.
 */

import { lengthOf, superscript } from './fraction.ts';

/** From `low` to `high`, in units of 2⁻ᵖ. Null is an end that is not known. */
export type Ends = { readonly low: bigint | null; readonly high: bigint | null };

const SPARE = 40;
const SLACK = 1n << 20n;
/** So often a power of e is halved before its series begins, and then squared again. A small number has a short series. */
const HALVINGS = 8;
/** A power larger than 2 to this is only known to be large. It is a little more than what a float can hold. */
const LARGE = 1100n;

const shiftUp = (n: bigint, by: number) => (by >= 0 ? n << BigInt(by) : n >> BigInt(-by));
/** The quotient rounded towards the lower number, and towards the higher. */
export const below = (a: bigint, b: bigint) => (a % b !== 0n && a < 0n !== b < 0n ? a / b - 1n : a / b);
export const above = (a: bigint, b: bigint) => -below(-a, b);

/** The largest whole number whose n-th power is not above `x`. */
export function rootBelow(x: bigint, n: number): bigint {
  if (x < 2n) return x;
  const degree = BigInt(n);
  // Newton's steps come down to the root from above and never pass it.
  let guess = 1n << BigInt(Math.ceil(lengthOf(x) / n));
  for (;;) {
    const next = ((degree - 1n) * guess + x / guess ** (degree - 1n)) / degree;
    if (next >= guess) return guess;
    guess = next;
  }
}

/** The arcus tangent of x, or with `sign` 1 the area one, by its series, for a number well within one. */
function arc(x: bigint, bits: number, sign: 1n | -1n): bigint {
  const square = sign * ((x * x) >> BigInt(bits));
  let sum = 0n;
  let power = x;
  for (let n = 1n; power !== 0n && power !== -1n; n += 2n) {
    sum += power / n;
    power = (power * square) >> BigInt(bits);
  }
  return sum;
}

const constants = new Map<string, bigint>();
function constant(name: string, bits: number, make: (bits: number) => bigint): bigint {
  const key = `${name}${bits}`;
  let value = constants.get(key);
  // A few guard bits of its own make it right to the last one that is given out, or the one beside it.
  if (value === undefined) constants.set(key, (value = make(bits + 32) >> 32n));
  return value;
}
const part = (bits: number, by: bigint) => (1n << BigInt(bits)) / by;
/** π after Machin, and ln 2, both cut off. */
export const piBelow = (bits: number) => constant('pi', bits, (p) => 16n * arc(part(p, 5n), p, -1n) - 4n * arc(part(p, 239n), p, -1n));
export const ln2Below = (bits: number) => constant('ln2', bits, (p) => 2n * arc(part(p, 3n), p, 1n));

/** What is not known better than by so many units of `from` bits, in `to` bits. */
const around = (value: bigint, from: number, to: number): Ends => ({
  low: shiftUp(value - SLACK, to - from),
  high: -shiftUp(-value - SLACK, to - from),
});

/** The same where something is known for certain: that it is not below a number, or not above it. */
const within = ({ low, high }: Ends, least: bigint | null, most: bigint | null): Ends => ({
  low: least !== null && low! < least ? least : low,
  high: most !== null && high! > most ? most : high,
});

export function exponential(x: bigint, bits: number): Ends {
  const steps = below(x, ln2Below(bits));
  if (steps > LARGE) return { low: 1n << (LARGE + BigInt(bits)), high: null };
  if (steps < BigInt(-bits - 2)) return { low: 0n, high: 1n };
  const p = bits + SPARE + HALVINGS + Math.max(0, Number(steps)) + lengthOf(steps);
  const rest = (shiftUp(x, p - bits) - steps * ln2Below(p)) >> BigInt(HALVINGS);
  let sum = 0n;
  let term = 1n << BigInt(p);
  for (let n = 1n; term !== 0n && term !== -1n; n++) {
    sum += term;
    term = ((term * rest) >> BigInt(p)) / n;
  }
  // The square of a power of e is that of twice the number. What is not known of it doubles each time.
  for (let i = 0; i < HALVINGS; i++) sum = (sum * sum) >> BigInt(p);
  // What was cut off ln 2 counts once for every step.
  const one = 1n << BigInt(bits);
  return within(around(sum, p - Number(steps), bits), x >= 0n ? one : 0n, x > 0n ? null : one);
}

export function logarithm(x: bigint, bits: number): Ends {
  const steps = x.toString(2).length - 1 - bits;
  const p = bits + SPARE + 16;
  const size = shiftUp(x, p - bits - steps);
  // Where x has more bits than there is room for, what is cut off is less than one unit.
  const one = 1n << BigInt(p);
  const share = ((size - one) << BigInt(p)) / (size + one);
  // On which side of zero it lies is plain to see, and it is not lost in what may be wrong.
  return within(around(2n * arc(share, p, 1n) + BigInt(steps) * ln2Below(p), p, bits), x >= 1n << BigInt(bits) ? 0n : null, x <= 1n << BigInt(bits) ? 0n : null);
}

/** The sine of x and of so many quarter turns more. */
export function sine(x: bigint, quarters: number, bits: number): Ends {
  const p = bits + SPARE;
  // The larger the angle, the more digits of π it takes to know what is left of it.
  const more = Math.max(0, lengthOf(x) - bits) + 4;
  const quarter = piBelow(p + more) >> 1n;
  const wide = shiftUp(x, SPARE + more);
  const turns = below(2n * wide + quarter, 2n * quarter);
  const rest = (wide - turns * quarter) >> BigInt(more);
  const place = Number((((turns + BigInt(quarters)) % 4n) + 4n) % 4n);
  const square = (rest * rest) >> BigInt(p);
  let term = place % 2 ? 1n << BigInt(p) : rest;
  let sum = 0n;
  for (let n = place % 2 ? 1n : 2n; term !== 0n && term !== -1n; n += 2n) {
    sum += term;
    term = -((term * square) >> BigInt(p)) / (n * (n + 1n));
  }
  const one = 1n << BigInt(bits);
  if (x === 0n) return { low: [0n, one, 0n, -one][quarters % 4], high: [0n, one, 0n, -one][quarters % 4] };
  return within(around(place >= 2 ? -sum : sum, p, bits), -one, one);
}

export function arcTangent(x: bigint, bits: number): Ends {
  if (x < 0n) {
    const { low, high } = arcTangent(-x, bits);
    return { low: -high!, high: -low! };
  }
  const p = bits + SPARE;
  const one = 1n << BigInt(p);
  const wide = shiftUp(x, SPARE);
  const turned = wide > one;
  let slope = turned ? (one * one) / wide : wide;
  // Half the angle has a slope that is known from this one. Three times, and the series is short.
  for (let i = 0; i < 3; i++) slope = (slope << BigInt(p)) / (one + rootBelow(one * one + slope * slope, 2));
  const angle = 8n * arc(slope, p, -1n);
  return within(around(turned ? (piBelow(p) >> 1n) - angle : angle, p, bits), 0n, x ? null : 0n);
}

/** In which quarter turn a number lies, for the lowest and the highest it can be. They differ only right at a border. */
export function quarterOf(x: bigint, bits: number): bigint {
  const p = bits + SPARE + lengthOf(x);
  return below(2n * shiftUp(x, p - bits), piBelow(p));
}

/** A number in units of 2⁻ᵖ as people write it, with so many digits that count, and never beyond it in the direction that is asked for. */
export function spell(value: bigint, bits: number, up: boolean, digits = 4): string {
  if (value === 0n) return '0';
  const size = value < 0n ? -value : value;
  const away = up === value > 0n;
  const one = 1n << BigInt(bits);
  // The power of ten that leaves the wanted number of digits before the point.
  let shift = digits - Math.floor((lengthOf(size) - bits) * Math.log10(2)) - 1;
  const scaled = () => {
    const [by, under] = shift >= 0 ? [size * 10n ** BigInt(shift), one] : [size, one * 10n ** BigInt(-shift)];
    return away ? above(by, under) : by / under;
  };
  let whole = scaled();
  while (String(whole).length !== digits) {
    shift += digits - String(whole).length;
    whole = scaled();
  }
  const text = String(whole);
  const power = digits - 1 - shift;
  const minus = value < 0n ? '−' : '';
  const trim = (s: string) => (s.includes('.') ? s.replace(/\.?0*$/, '') : s);
  if (power < -4 || power > 6) return `${minus}${trim(`${text[0]}.${text.slice(1)}`)} × 10${superscript(power)}`;
  if (power < 0) return minus + trim(`0.${'0'.repeat(-power - 1)}${text}`);
  return minus + trim(`${text.slice(0, power + 1).padEnd(power + 1, '0')}.${text.slice(power + 1)}`);
}
