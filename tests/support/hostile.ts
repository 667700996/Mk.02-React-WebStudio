/**
 * A GPU that uses every freedom the WGSL specification leaves it: results are rounded up or down as it
 * likes, what is below 2⁻¹²⁶ counts as 0 or not, and where a number overflows or is none, anything comes
 * out. The interpreter becomes one while `hostile` runs.
 *
 * It takes the place of `Math.fround`, so this has to be imported before anything that rounds.
 */
import type { Random } from './property.ts';

const nearest = Math.fround;
const cell = new Float32Array(1);
const bits = new Int32Array(cell.buffer);
let random: Random | null = null;

function round(x: number): number {
  const near = nearest(x);
  if (!random) return near;
  if (!Number.isFinite(near)) return [NaN, Infinity, -Infinity, 0, 1, -3.5, 1e30][Math.floor(random() * 7)];
  let result = near;
  if (near !== x && random() < 0.5) {
    cell[0] = near;
    bits[0] += near > 0 === near < x ? 1 : -1;
    result = near === 0 ? Math.sign(x) * 2 ** -149 : cell[0];
  }
  return Math.abs(result) < 2 ** -126 && random() < 0.5 ? 0 : result;
}
Math.fround = round;

export function hostile<T>(by: Random, run: () => T): T {
  random = by;
  try {
    return run();
  } finally {
    random = null;
  }
}
