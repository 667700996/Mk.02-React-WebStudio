/**
 * # Away from a point in a straight line
 *
 * A curve comes to a point from the right and leaves to the right again. Has it a tip there, or does it only bend round? In a picture the
 * two look alike as soon as the bend is tight. But a tip that points along an axis leaves all of its other side to one sign, and a bend
 * has different signs before and behind it. So it is enough to know the sign of f on two rays that go up from the point, one to the left
 * and one to the right.
 *
 * Right at the point f is zero, and close to it the first of its slopes along the ray that is not zero decides. Whether a slope is zero
 * is settled by algebra, and which sign it has otherwise by a box around the point that is made smaller until there is no doubt.
 */

import { compare, fraction, plus, times, type Fraction } from '../numbers/fraction.ts';
import { createAt } from './column.ts';
import type { Point } from './meet.ts';
import { alongRay, type Plane } from './plane.ts';
import { signOf, type Poly } from './poly.ts';
import { around } from './roots.ts';

type Ends = readonly [low: Fraction, high: Fraction];

/** All that a sum of powers can be between two ends, each number before a power given by ends as well. */
function endsOf(numbers: readonly Ends[], [low, high]: Ends): Ends {
  return numbers.reduceRight<Ends>(([least, most], [from, to]) => {
    const all = [times(least, low), times(least, high), times(most, low), times(most, high)].sort(compare);
    return [plus(all[0], from), plus(all[3], to)];
  }, [fraction(0n), fraction(0n)]);
}

function isZeroAt(f: Plane, { x, y }: Point): boolean {
  const at = createAt(x);
  // What it has in common with the polynomial of y, at this very x. That has no other root as close to y.
  const common = at.shared(at.column(f), y.poly.map((n): Poly => (n ? [n] : [])));
  return common.length > 1 && at.counter(common)(...around(y, y.power + 1)) > 0;
}

/** Bits after which a slope that still may be zero is asked by algebra. */
const DOUBT = 40;

/** The sign of f close to a point on the ray that leads `across` to the right for every step up. It is zero only all along a line. */
function signAlong(f: Plane, { x, y }: Point, across: bigint): number {
  let slope = f;
  let isSure = false;
  for (let bits = 8; slope.length; bits += 8) {
    const [ofX, ofY] = [x, y].map((root): Ends => around(root, bits));
    const [least, most] = endsOf(slope.map((row) => endsOf(row.map((n): Ends => [fraction(n), fraction(n)]), ofX)), ofY);
    if (least.over > 0n || most.over < 0n) return signOf(least.over || most.over);
    if (isSure || bits < DOUBT) continue;
    if (isZeroAt(slope, { x, y })) slope = alongRay(slope, across);
    else isSure = true;
  }
  return 0;
}

/** Whether two branches that both leave a point to the same side along x end in a tip there, and do not bend round. */
export function isTipAt(f: Plane, point: Point): boolean {
  for (let across = 1n; ; across++) {
    const [right, left] = [across, -across].map((way) => signAlong(f, point, way));
    if (right && left) return right === left;
  }
}
