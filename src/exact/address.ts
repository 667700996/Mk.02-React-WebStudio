/**
 * # A picture in an address
 *
 * The formula, the width of a pixel and the middle of the window, all as whole numbers. So a link leads to the same place to the last
 * digit, even where a pixel is smaller than anything that a float could name.
 */

import { fraction, fractionOf, over, times, type Fraction } from './numbers/fraction.ts';
import { widthOf } from './plot/frames.ts';
import type { Frame } from './plot/machine.ts';

export type Place = { x: Fraction; y: Fraction; /** Width of a pixel of the page. */ pixel: Fraction };

/** Characters. No formula or place that this page makes is longer. */
const LONGEST = 1200;
const NUMBERS = /~(\d{1,4})_(-?\d{1,3})_(-?\d{1,300})_(-?\d{1,300})$/;

/** `ratio` pixels of the picture make one of the page. */
export function placeOf(frame: Frame, ratio: number): Place {
  const step = widthOf(frame);
  const middle = (count: bigint, half: number) => times(fraction(2n * count + BigInt(half), 2n), step);
  return { x: middle(frame.column, frame.width), y: middle(frame.row, -frame.height), pixel: times(step, fractionOf(ratio)) };
}

/** For a link. The place is left out if there is none. The ratio is a whole number or half of one. */
export function printPlot(text: string, frame: Frame | null, ratio: number): string {
  if (!frame) return encodeURIComponent(text);
  const { digits, power, column, row, width, height } = frame;
  // In half pixels everything is a whole number.
  const middles = [2n * column + BigInt(width), 2n * row - BigInt(height)].map((count) => 2n * count * BigInt(digits));
  return `${encodeURIComponent(text)}~${[2 * digits * ratio, power - 1, ...middles].join('_')}`;
}

/** Null if it cannot be read. */
export function readPlot(address: string): { text: string; place: Place | null } | null {
  if (address.length > LONGEST) return null;
  const numbers = NUMBERS.exec(address);
  try {
    const text = decodeURIComponent(numbers ? address.slice(0, numbers.index) : address);
    if (!numbers) return { text, place: null };
    const [digits, power, x, y] = numbers.slice(1).map(BigInt);
    const unit = power < 0n ? over(fraction(1n), fraction(1n << -power)) : fraction(1n << power);
    if (!digits) return null;
    return { text, place: { x: times(fraction(x, 2n), unit), y: times(fraction(y, 2n), unit), pixel: times(fraction(digits), unit) } };
  } catch {
    return null; // Cut off in the middle of a letter.
  }
}
