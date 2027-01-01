/**
 * # Once around a point
 *
 * Two curves cross in a pixel. How can that be proven, when nobody can say exactly where? By a walk. All the way round a small square one
 * looks at the signs of both sides' differences, taken together as a direction: the first one says east or west, the second north or
 * south. If the direction is known on every step and has turned once in all when the walk is over, there is a point inside where both are
 * zero. If there were none, the square could be drawn together to a point without a break, and a direction that turns once cannot come to
 * rest like that.
 *
 * It does not matter how the two curves are written or how they lie, and no slope has to be known.
 */

import { ABOVE, BELOW } from '../formula/parse.ts';
import type { Box, Point } from './settle.ts';

/** Stretches on each side of the square. */
const STEPS = 12;

/** The way round a box, as short straight stretches. */
export function wayAround([left, top, right, bottom]: Box): Box[] {
  const corners: Point[] = [[left, top], [right, top], [right, bottom], [left, bottom]];
  const stops = corners.flatMap(([x, y], i) => {
    const [toX, toY] = corners[(i + 1) % 4];
    return Array.from({ length: STEPS }, (_, step): Point => [x + Math.floor(((toX - x) * step) / STEPS), y + Math.floor(((toY - y) * step) / STEPS)]);
  });
  return stops.map(([x, y], i): Box => {
    const [u, v] = stops[(i + 1) % stops.length];
    return [Math.min(x, u), Math.min(y, v), Math.max(x, u), Math.max(y, v)];
  });
}

/** East, north, west or south, or −1 if neither sign is known. */
const directionOf = (first: number, second: number) => (first === ABOVE ? 0 : second === ABOVE ? 1 : first === BELOW ? 2 : second === BELOW ? 3 : -1);

/** How often the direction turns on the way, or nought if it is not known everywhere. */
export function turnsOn(signs: readonly (readonly [first: number, second: number])[]): number {
  const directions = signs.map(([first, second]) => directionOf(first, second));
  if (directions.includes(-1)) return 0;
  const quarters = directions.map((direction, i) => (directions[(i + 1) % directions.length] - direction + 4) % 4);
  // Where two stretches touch, both have to be right, so it can never turn about at once.
  return quarters.includes(2) ? 0 : quarters.reduce((sum, quarter) => sum + (quarter === 3 ? -1 : quarter), 0) / 4;
}
