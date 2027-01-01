/**
 * # Windows on the plane
 *
 * A window begins at a whole number of pixels from the middle of the plane, and a pixel is as wide as a number of at most eight binary
 * digits. So a corner of a pixel is never rounded, near the middle or far from it, at any size. Moving and zooming go from one such
 * window to the next.
 */

import { compare, fraction, fractionOf, minus, over, plus, raised, times, type Fraction } from '../numbers/fraction.ts';
import type { Frame } from './machine.ts';

const TWO = fraction(2n);
/** The widest and the narrowest pixel, as powers of two. Beyond the latter a single look takes too long. */
const WIDEST = 12;
const NARROWEST = -800;

export const widthOf = ({ digits, power }: { digits: number; power: number }): Fraction => times(fraction(BigInt(digits)), raised(TWO, power));
const nearest = ({ over, under }: Fraction): bigint => {
  const twice = 2n * over + under;
  return twice / (2n * under) - (twice < 0n && twice % (2n * under) !== 0n ? 1n : 0n);
};

/** The width of a pixel that is closest to a wanted one, always with eight digits, so that each width is written in one way. */
export function pixelNear(wanted: Fraction): { digits: number; power: number } {
  let power = wanted.over.toString(2).length - wanted.under.toString(2).length - 8;
  power = Math.max(NARROWEST, Math.min(WIDEST, power));
  let digits = Number(nearest(over(wanted, raised(TWO, power))));
  while (digits > 255 && power < WIDEST) digits = Number(nearest(over(wanted, raised(TWO, ++power))));
  return { digits: Math.max(1, Math.min(255, digits)), power };
}

/** A window whose middle is a given point, as closely as pixels allow. */
export function frameAround(x: Fraction, y: Fraction, wanted: Fraction, width: number, height: number): Frame {
  const pixel = pixelNear(wanted);
  const step = widthOf(pixel);
  return { ...pixel, column: nearest(over(x, step)) - BigInt(Math.floor(width / 2)), row: nearest(over(y, step)) + BigInt(Math.floor(height / 2)), width, height };
}

export function pointAt(frame: Frame, across: number, down: number): [x: Fraction, y: Fraction] {
  const step = widthOf(frame);
  return [times(plus(fraction(frame.column), fractionOf(across)), step), times(minus(fraction(frame.row), fractionOf(down)), step)];
}

/** The window from so much closer, in which the point under the pointer stays where it is. */
export function zoomed(frame: Frame, factor: number, across: number, down: number): Frame {
  const step = widthOf(frame);
  let pixel = pixelNear(over(step, fractionOf(factor)));
  // So small a step that it is rounded away would never get anywhere.
  if (factor !== 1 && pixel.digits === frame.digits && pixel.power === frame.power) pixel = pixelNear(times(step, fraction(factor > 1 ? 254n : 257n, 255n)));
  const [x, y] = pointAt(frame, across, down);
  const next = widthOf(pixel);
  return { ...frame, ...pixel, column: nearest(minus(over(x, next), fractionOf(across))), row: nearest(plus(over(y, next), fractionOf(down))) };
}

export const moved = (frame: Frame, across: number, down: number): Frame => ({ ...frame, column: frame.column - BigInt(Math.round(across)), row: frame.row + BigInt(Math.round(down)) });

/** Where the picture of one window lies in another: how much larger it is, and where its corner comes to be. */
export function placeIn(old: Frame, now: Frame): { scale: number; x: number; y: number } {
  const [from, to] = [widthOf(old), widthOf(now)];
  const numberOf = ({ over, under }: Fraction) => {
    // Far away it does not matter where exactly.
    const size = Number((over * 65536n) / under) / 65536;
    return Math.max(-1e7, Math.min(1e7, size));
  };
  return {
    scale: numberOf(over(from, to)),
    x: numberOf(minus(over(times(fraction(old.column), from), to), fraction(now.column))),
    y: numberOf(minus(fraction(now.row), over(times(fraction(old.row), from), to))),
  };
}

/** Whether floats still tell the parts of a pixel apart. Beyond that the slow machine draws alone. */
export function isWithinFloats({ digits, power, column, row, width, height }: Frame): boolean {
  const farthest = [column, column + BigInt(width), row, row - BigInt(height)].map((n) => (n < 0n ? -n : n)).reduce((a, b) => (a > b ? a : b));
  return power > -900 && compare(times(fraction(farthest), fraction(BigInt(digits))), raised(TWO, 46)) < 0;
}
