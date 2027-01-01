/**
 * # Where on the plane
 *
 * Lines at round numbers, as far apart as a reader needs them, at any depth. Their places come from fractions, so they stand where they
 * say even where a float could not tell two of them apart. A number with too many digits for its place keeps the last ones, for the
 * others are the same all over the window.
 */

import { compare, decimal, fraction, over, raised, superscript, times, type Fraction } from '../numbers/fraction.ts';
import { widthOf } from './frames.ts';
import type { Frame } from './machine.ts';

export type Tick = { /** Pixels from the left or upper edge. */ at: number; label: string; isZero: boolean };

const TEN = fraction(10n);
/** Letters that a label may have. */
const LONGEST = 8;
/** From this power of ten on, a line is numbered in it. */
const LARGE = 5;

/** The place of the first digit of a number: 0 for ones, -1 for tenths. */
export function tensOf(value: Fraction): number {
  let tens = Math.floor((value.over.toString(2).length - value.under.toString(2).length) * Math.log10(2)) - 1;
  while (compare(value, raised(TEN, tens + 1)) >= 0) tens += 1;
  return tens;
}

/** The round numbers in a window along one side, no closer than `apart` pixels. */
export function ticksOf(frame: Frame, along: 'x' | 'y', apart: number): Tick[] {
  const pixel = widthOf(frame);
  const least = times(pixel, fraction(BigInt(Math.ceil(apart))));
  const tens = tensOf(least);
  const digit = [1n, 2n, 5n, 10n].find((by) => compare(times(fraction(by), raised(TEN, tens)), least) >= 0)!;
  const step = times(fraction(digit), raised(TEN, tens));
  const [count, ones] = digit === 10n ? [1n, tens + 1] : [digit, tens];
  const labelOf = (n: bigint) => {
    if (n === 0n) return '0';
    const text = ones < LARGE ? decimal(times(fraction(n), step), Math.max(0, -ones)) : decimal(fraction(n * count), 0);
    const short = text.length > LONGEST ? `${n < 0n ? text[0] : ''}…${text.slice(-5)}` : text;
    return ones < LARGE ? short : `${short}·10${superscript(ones)}`;
  };
  const [from, length] = along === 'x' ? [frame.column, frame.width] : [frame.row - BigInt(frame.height), frame.height];
  // Pixels from zero to the first line, and from there to the next.
  const { over: up, under } = over(step, pixel);
  const first = (from * under) / up - 1n;
  const ticks: Tick[] = [];
  for (let n = first; ; n++) {
    const at = Number(((n * up - from * under) * 1024n) / under) / 1024;
    if (at > length) return along === 'x' ? ticks : ticks.reverse();
    if (at < 0) continue;
    ticks.push({ at: along === 'x' ? at : length - at, label: labelOf(n), isZero: n === 0n });
  }
}
