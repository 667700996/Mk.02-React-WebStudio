/**
 * # The slow machine
 *
 * The same formula in whole numbers of any length. It owes nothing to the fast machine: no rounding of the processor, none of its
 * functions. So where both have looked at a place, two programs agree, and where the picture goes so deep that floats cannot tell one
 * pixel from the next, this one goes on alone.
 */

import { ABOVE, AT, BELOW } from '../formula/parse.ts';
import { compare, fraction } from '../numbers/fraction.ts';
import { above, arcTangent, below, exponential, logarithm, piBelow, quarterOf, rootBelow, sine, spell, type Ends } from '../numbers/fixed.ts';
import { LOWER, MAYBE, NONE, PARTS, signsFor, signsOn, SMOOTH, SOMETHING, staysOff, throughCases, UPPER, type Frame, type Machine } from './machine.ts';
import type { Tape } from './tape.ts';

/** What a value can be, and how much is known of it. */
type Value = Ends & { readonly known: number };
/** With its signs, which can say more than its ends: a number near zero may have been rounded to it. */
type Signed = Value & { readonly signs: number };
type Sum = bigint | null;

const least = (...of: Sum[]): Sum => (of.includes(null) ? null : of.reduce((a, b) => (b! < a! ? b : a)));
const most = (...of: Sum[]): Sum => (of.includes(null) ? null : of.reduce((a, b) => (b! > a! ? b : a)));
const total = (a: Sum, b: Sum): Sum => (a === null || b === null ? null : a + b);
const minus = (a: Sum): Sum => (a === null ? null : -a);

/** A power that has more bits than this before the point is only known to be large. */
const LARGE = 1n << 16n;

/** `spare` bits are kept behind those that tell one part of a pixel from the next. */
export function createWholes(tape: Tape, frame: Frame, spare = 48): Machine {
  const { steps, a, b, forks, limits, bare, asked } = tape;
  const { digits, power, column, row } = frame;
  /** Parts of a pixel are whole numbers here, and so is all that is made of them by adding. */
  const bits = Math.max(64, Math.log2(PARTS) - power + spare);
  const unit = BigInt(digits) << BigInt(bits + power - Math.log2(PARTS));
  const one = 1n << BigInt(bits);
  const [firstColumn, firstRow] = [column * BigInt(PARTS), row * BigInt(PARTS)];
  const values = new Array<Signed>(steps.length);
  let found: Signed[] = [];
  let signs: number[] = [];
  let place = [0, 0, 0, 0];
  const taken = new Uint8Array(steps.length);
  /** At which quotients of nought over nought the last look came close to that point. */
  const isClose = new Uint8Array(steps.length);
  const largest = 1n << (BigInt(bits) + LARGE);

  function times(p: Ends, q: Ends): Ends {
    if (p.low !== null && p.high !== null && q.low !== null && q.high !== null) {
      const all = [p.low * q.low, p.low * q.high, p.high * q.low, p.high * q.high];
      return { low: least(...all)! >> BigInt(bits), high: -(-most(...all)! >> BigInt(bits)) };
    }
    // An open end counts as endless. Times zero that is zero, as every number it stands for is a finite one.
    const ends = ({ low, high }: Ends) => [low ?? -Infinity, high ?? Infinity];
    const all = ends(p).flatMap((x) => ends(q).map((y) => (typeof x === 'bigint' && typeof y === 'bigint' ? x * y : !x || !y ? 0n : x < 0 === y < 0 ? Infinity : -Infinity)));
    const [low, high] = [all.reduce((x, y) => (y < x ? y : x)), all.reduce((x, y) => (y > x ? y : x))];
    return { low: typeof low === 'bigint' ? low >> BigInt(bits) : null, high: typeof high === 'bigint' ? -(-high >> BigInt(bits)) : null };
  }
  /** `isOff` says that what stands below the line is never zero, however close it comes. */
  function share(p: Value, whole: Value, isOff: boolean, taken = 0): Value {
    let q = whole;
    const known = Math.min(p.known, q.known);
    if (q.low === 0n && q.high === 0n) return { low: null, high: null, known: NONE };
    const isAcross = (q.low === null || q.low < 0n) && (q.high === null || q.high > 0n);
    if (isAcross && taken) q = taken === LOWER ? { ...q, high: 0n } : { ...q, low: 0n };
    else if (isAcross) return { low: null, high: null, known: MAYBE };
    // One over it. An end at zero gives an open one, and an open one gives zero.
    const inverse = {
      low: q.high === 0n ? null : q.high === null ? 0n : below(one * one, q.high),
      high: q.low === 0n ? null : q.low === null ? 0n : above(one * one, q.low),
    };
    if (p.low !== null && p.high !== null && q.low !== null && q.high !== null && q.low !== 0n && q.high !== 0n) {
      const all = [p.low, p.high].flatMap((over) => [q.low!, q.high!].map((under) => [over * one, under] as const));
      return { low: least(...all.map(([x, y]) => below(x, y))), high: most(...all.map(([x, y]) => above(x, y))), known };
    }
    return { ...times(p, inverse), known: !isOff && (q.low === 0n || q.high === 0n) ? Math.min(known, MAYBE) : known };
  }
  /** A function that only grows, where it is known at both ends. At a single point those are the same, and it is asked once. */
  function growing({ low, high, known }: Value, at: (x: bigint) => Ends, bottom: Sum, top: Sum): Value {
    const first = low === null ? null : at(low);
    const last = high === low ? first : high === null ? null : at(high);
    return { low: first ? first.low : bottom, high: last ? last.high : top, known };
  }
  function wave({ low, high, known }: Value, quarters: number): Value {
    if (low === null || high === null) return { low: -one, high: one, known };
    const [first, last] = [low, high].map((x) => quarterOf(x, bits) + BigInt(quarters));
    const passes = (which: bigint) => below(last - which, 4n) > below(first - which, 4n);
    const from = sine(low, quarters, bits);
    const to = high === low ? from : sine(high, quarters, bits);
    return { low: passes(3n) ? -one : least(from.low, to.low), high: passes(1n) ? one : most(from.high, to.high), known };
  }
  function raised(p: Signed, n: number): Value {
    if (n < 0) return share({ low: one, high: one, known: SMOOTH }, raised(p, -n), !(p.signs & AT));
    const size = magnitude(p);
    if (n % 2 === 0 || (p.low !== null && p.low >= 0n)) return { ...powers(size, n), known: p.known };
    if (p.high !== null && p.high <= 0n) {
      const { low, high } = powers(size, n);
      return { low: minus(high), high: minus(low), known: p.known };
    }
    return { low: minus(powers({ low: 0n, high: minus(p.low) }, n).high), high: powers({ low: 0n, high: p.high }, n).high, known: p.known };
  }
  function powers({ low, high }: Ends, n: number): Ends {
    // Beyond that many bits a number would soon fill the memory.
    const capped = (ends: Ends): Ends => ({ low: ends.low! > largest ? largest : ends.low, high: ends.high === null || ends.high > largest ? null : ends.high });
    let [result, square]: Ends[] = [{ low: one, high: one }, { low, high }];
    for (let left = n; left; left = Math.floor(left / 2)) {
      if (left % 2) result = capped(times(result, square));
      if (left > 1) square = capped(times(square, square));
    }
    return result;
  }
  const magnitude = ({ low, high }: Ends): Ends => {
    if (low !== null && low >= 0n) return { low, high };
    if (high !== null && high <= 0n) return { low: -high, high: minus(low) };
    return { low: 0n, high: most(minus(low), high) };
  };
  const rootAt = (n: number) => (x: bigint): Ends => {
    if (x < 0n) {
      const { low, high } = rootAt(n)(-x);
      return { low: minus(high), high: minus(low) };
    }
    const lifted = x << BigInt(bits * (n - 1));
    const root = rootBelow(lifted, n);
    return { low: root, high: root ** BigInt(n) === lifted ? root : root + 1n };
  };
  const signOf = (x: Sum, otherwise: bigint) => (x === null ? otherwise : x > 0n ? one : x < 0n ? -one : 0n);

  /** Nought over nought: the quotient lies where that of how both grow does. Null if that cannot be said here. */
  function approach(i: number, p: Value, q: Value): Value | null {
    const limit = limits.get(i);
    isClose[i] = 0;
    if (!limit || p.known < SMOOTH || q.known < SMOOTH || (q.low === 0n && q.high === 0n)) return null;
    const [by, under, letter] = [values[limit.by], values[limit.under], values[limit.letter]];
    const grows = under.known !== NONE && ((under.low !== null && under.low > 0n) || (under.high !== null && under.high < 0n) || (limit.isNested && !!isClose[limit.by]));
    if (!grows || by.known === NONE || compare(fraction(letter.low!, one), limit.at) > 0 || compare(fraction(letter.high!, one), limit.at) < 0) return null;
    isClose[i] = 1;
    return { low: by.low, high: by.high, known: MAYBE };
  }

  function work(i: number): Value {
    const [p, q] = [values[a[i]], values[b[i]]];
    const known = Math.min(p?.known ?? SMOOTH, q?.known ?? SMOOTH);
    if (known === NONE) return { low: null, high: null, known };
    const number = tape.numbers[i];
    switch (steps[i]) {
      case 'number': return { low: below(number!.over << BigInt(bits), number!.under), high: above(number!.over << BigInt(bits), number!.under), known };
      case 'pi': return { low: piBelow(bits), high: piBelow(bits) + 1n, known };
      case 'x': return { low: (firstColumn + BigInt(place[0])) * unit, high: (firstColumn + BigInt(place[2])) * unit, known };
      case 'y': return { low: (firstRow - BigInt(place[3])) * unit, high: (firstRow - BigInt(place[1])) * unit, known };
      case 'add': return { low: total(p.low, q.low), high: total(p.high, q.high), known };
      case 'subtract': return { low: total(p.low, minus(q.high)), high: total(p.high, minus(q.low)), known };
      case 'multiply': return { ...times(p, q), known };
      case 'divide': return approach(i, p, q) ?? share(p, q, !(q.signs & AT), taken[i]);
      case 'power': return raised(p, Number(number!.over));
      case 'root': {
        const n = Number(number!.over);
        if (n % 2) return growing(p, rootAt(n), null, null);
        if (p.high !== null && p.high < 0n) return { low: null, high: null, known: NONE };
        const inside = p.low !== null && p.low >= 0n;
        return growing({ low: inside ? p.low : 0n, high: p.high, known: inside ? known : Math.min(known, MAYBE) }, rootAt(n), 0n, null);
      }
      case 'exp': return growing(p, (x) => exponential(x, bits), 0n, null);
      case 'log': {
        if (p.high !== null && p.high <= 0n) return { low: null, high: null, known: NONE };
        const inside = p.low !== null && p.low > 0n;
        return growing({ low: inside ? p.low : null, high: p.high, known: inside || p.signs === ABOVE ? known : Math.min(known, MAYBE) }, (x) => logarithm(x, bits), null, null);
      }
      case 'sin': return wave(p, 0);
      case 'cos': return wave(p, 1);
      case 'atan': return growing(p, (x) => arcTangent(x, bits), -((piBelow(bits) >> 1n) + 1n), (piBelow(bits) >> 1n) + 1n);
      case 'abs': return { ...magnitude(p), known };
      case 'floor': {
        const down = (x: Sum) => (x === null ? null : (x >> BigInt(bits)) << BigInt(bits));
        const [low, high] = [down(p.low), down(p.high)];
        if (low !== null && low === high) return { low, high, known };
        const isStep = low !== null && high === low + one;
        return { low: isStep && taken[i] === UPPER ? high : low, high: isStep && taken[i] === LOWER ? low : high, known: Math.min(known, SOMETHING) };
      }
      case 'sign': {
        const [low, high] = [signOf(p.low, -one), signOf(p.high, one)];
        if (low === high) return { low, high, known };
        const way = [null, { low, high: low }, { low: high, high }, { low: 0n, high: 0n }][taken[i]];
        return { ...(way ?? { low, high }), known: Math.min(known, SOMETHING) };
      }
      case 'side': {
        const isBelow = p.low === null || p.low < 0n;
        return { low: isBelow ? -one : one, high: isBelow && p.high !== null && p.high <= 0n ? -one : one, known };
      }
      // An open end below says nothing of the greater of two, if the other is known there.
      case 'min': return { low: least(p.low, q.low), high: p.high === null ? q.high : q.high === null ? p.high : least(p.high, q.high), known };
      case 'max': return { low: p.low === null ? q.low : q.low === null ? p.low : most(p.low, q.low), high: most(p.high, q.high), known };
    }
  }
  function run(from: number, to: number) {
    for (let i = from; i < to; i++) {
      const value = work(i);
      const isOff = staysOff(steps[i], values[a[i]]?.signs, values[b[i]]?.signs, Number(tape.numbers[i]?.over));
      values[i] = { ...value, signs: signsAround(value) & (isOff ? BELOW | ABOVE : BELOW | AT | ABOVE) };
    }
  }

  function signsAround({ low, high }: Ends): number {
    const [under, over] = [low === null || low < 0n, high === null || high > 0n];
    return signsOn(under, (under || low === 0n) && (over || high === 0n), over);
  }
  const signsOf = ({ known, signs }: Signed) => signsFor(known, signs);

  return {
    tape,
    frame,
    look(...at) {
      place = at;
      run(0, bare);
      found = asked.map(({ at }) => values[at]);
      signs = found.map(signsOf);
      const [left, top, right, bottom] = at;
      if (left < right || top < bottom || signs.every((sign) => sign === BELOW || sign === ABOVE)) return;
      // At a point there may be nothing to round.
      const on = (count: bigint) => (power < 0 ? fraction(count * BigInt(digits), BigInt(PARTS) << BigInt(-power)) : fraction((count * BigInt(digits)) << BigInt(power), BigInt(PARTS)));
      tape.exactly(on(firstColumn + BigInt(left)), on(firstRow - BigInt(top))).forEach((value, term) => {
        if (!value) return;
        signs[term] = signsOn(value.over < 0n, value.over === 0n, value.over > 0n);
        found[term] = { signs: signs[term], low: below(value.over * unit * BigInt(PARTS), value.under), high: above(value.over * unit * BigInt(PARTS), value.under), known: SMOOTH };
      });
    },
    sharpen() {
      const here = place;
      const [left, top, right, bottom] = here;
      run(bare, steps.length);
      const [u, v] = [Math.floor((left + right) / 2), Math.floor((top + bottom) / 2)];
      const reach = (slope: number, back: number, on: number): Ends => (slope < 0 ? { low: 0n, high: 0n } : times(values[slope], { low: BigInt(back) * unit, high: BigInt(on) * unit }));
      const growth = asked.map(({ alongX, alongY }) => {
        if ([alongX, alongY].some((slope) => slope >= 0 && values[slope].known === NONE)) return null;
        const [x, y] = [reach(alongX, left - u, right - u), reach(alongY, v - bottom, v - top)];
        return { low: total(x.low, y.low), high: total(x.high, y.high) };
      });
      place = [u, v, u, v];
      run(0, bare);
      place = here;
      found = found.map((value, term) => {
        const by = growth[term];
        if (!by || value.known < SMOOTH) return value;
        const middle = values[asked[term].at];
        const [low, high] = [total(middle.low, by.low), total(middle.high, by.high)];
        const ends = { low: low === null ? value.low : value.low === null ? low : most(low, value.low), high: high === null ? value.high : value.high === null ? high : least(high, value.high) };
        return { ...ends, known: value.known, signs: value.signs & signsAround(ends) };
      });
      signs = found.map(signsOf);
    },
    fork() {
      const before = signs;
      signs = asked.map(() => 0);
      throughCases(forks, taken, () => {
        run(0, bare);
        signs = signs.map((sign, term) => sign | signsOf(values[asked[term].at]));
      });
      signs = signs.map((sign, term) => sign & before[term]);
    },
    signs: (term) => signs[term],
    spell: (term) => [found[term].low === null ? '−∞' : spell(found[term].low, bits, false), found[term].high === null ? '∞' : spell(found[term].high, bits, true)],
  };
}
