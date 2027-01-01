/**
 * # Which one is meant
 *
 * A pointer rests on a pixel, and a reader means a thing. The place of every dot is worked out the way the GPU does it, and the closest
 * wins. There is no index to keep up to date while the dots move: one pass over plain numbers is short enough for every movement of the
 * pointer.
 */

import { lensOf, type Matrix, type Point } from './camera.ts';

/** Four numbers a dot: x, y, z and radius. */
type Shape = Float32Array;

/** The dot closest to a place on the screen, or -1. The place is at most `reach` pixels outside its edge. Of two there, the one nearer to the camera is meant. */
export function nearest(
  shape: Shape,
  count: number,
  camera: Matrix,
  width: number,
  height: number,
  x: number,
  y: number,
  reach = 8,
): number {
  const lens = lensOf(camera, height);
  const [halfWidth, halfHeight] = [width / 2, height / 2];
  const [xx, xy, xw, yx, yy, yw, zx, zy, zw, ox, oy, ow] = [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15].map((i) => camera[i]);
  const [zz, oz, xz, yz] = [camera[10], camera[14], camera[2], camera[6]];
  let found = -1;
  let least = Infinity;
  let front = Infinity;
  for (let i = 0, at = 0; i < count; i++, at += 4) {
    const a = shape[at];
    const b = shape[at + 1];
    const c = shape[at + 2];
    const distance = xw * a + yw * b + zw * c + ow;
    if (xz * a + yz * b + zz * c + oz <= -distance) continue; // Behind the camera, or too near to be drawn.
    const right = halfWidth + ((xx * a + yx * b + zx * c + ox) / distance) * halfWidth - x;
    const down = halfHeight - ((xy * a + yy * b + zy * c + oy) / distance) * halfHeight - y;
    const away = right * right + down * down;
    if (away > least || (away === least && distance >= front)) continue;
    const edge = reach + (shape[at + 3] * lens) / distance;
    if (away > edge * edge) continue;
    found = i;
    least = away;
    front = distance;
  }
  return found;
}

export type Bounds = { min: Point; max: Point };

export function boundsOf(shape: Shape, count: number): Bounds {
  const min: Point = [Infinity, Infinity, Infinity];
  const max: Point = [-Infinity, -Infinity, -Infinity];
  for (let at = 0; at < count * 4; at += 4) {
    const radius = shape[at + 3];
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], shape[at + axis] - radius);
      max[axis] = Math.max(max[axis], shape[at + axis] + radius);
    }
  }
  return { min, max };
}
