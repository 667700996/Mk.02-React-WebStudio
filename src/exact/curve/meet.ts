/**
 * # Where two curves meet
 *
 * Two different curves given by polynomials have only so many points in common, and all of them can be found, in the whole plane and not
 * only in a window. Every x that comes into question is a root of their resultant. In each of these columns the two are held against each
 * other with exact numbers, and what they share there are the points. Some columns have none: there they meet at a y that is no real
 * number, or without end far up.
 */

import { compare, type Fraction } from '../numbers/fraction.ts';
import { createAt, type At, type Column } from './column.ts';
import { resultant, shared, size, turned, type Plane } from './plane.ts';
import { highOf, lowOf, narrow, numbersIn, type Root } from './roots.ts';

export type Point = { x: Root; y: Root };

/** Which of some numbers is the one root of a column between two places. */
export function nameOf(at: At, column: Column, [low, high]: readonly [Fraction, Fraction], names: readonly Root[]): Root {
  const count = at.counter(column);
  let left = names;
  for (;;) {
    left = left.filter((name) => compare(highOf(name), low) > 0 && compare(lowOf(name), high) < 0);
    if (left.length === 1) return left[0];
    const middle = at.between(low, high, [column]);
    if (count(low, middle)) high = middle;
    else low = middle;
    for (const name of left) narrow(name, name.power + 4);
  }
}

/** All points of the plane that two curves have in common, or null if that is a whole curve. */
export function meeting(f: Plane, g: Plane): Point[] | null {
  if (size(shared(f, g))) return null;
  let names: Root[] | null = null;
  return numbersIn(resultant(f, g)).flatMap((x) => {
    const at = createAt(x);
    const column = at.shared(at.column(f), at.column(g));
    const fence = at.fenceOf(column);
    return fence.slice(1).map((high, i) => ({ x, y: nameOf(at, column, [fence[i], high], (names ??= numbersIn(resultant(turned(f), turned(g))))) }));
  });
}
