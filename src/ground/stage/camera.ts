/**
 * # Two ways of looking
 *
 * A camera is sixteen numbers: they take a point of the world to a place on the screen. `flat` looks at a sheet and keeps every length.
 * `orbit` circles a target and lets what is farther away look smaller. In both, x runs to the right, y runs down like the lines of a
 * page, and z comes towards the reader, so a flat drawing and the same drawing seen by an orbit from straight ahead agree. The matrices
 * are written out in closed form, column by column as WebGL reads them. The fourth number they give for a point is its distance along the
 * line of sight. The way back is the inverse matrix.
 */

export type Point = [x: number, y: number, z: number];
export type Matrix = Float32Array;

/** The point in the middle of the screen, and how many pixels one unit of the world takes. */
export type Flat = { x: number; y: number; scale: number };
/** Angles in radians. A yaw of zero looks along z, and a higher pitch looks down from higher up. */
export type Orbit = {
  target: Readonly<Point>;
  distance: number;
  yaw: number;
  pitch: number;
  fov: number;
};

/** How near a thing may come, as a share of the distance to the target. */
const NEAR = 0.02;
/** A sheet has no depth to see, but forgetting z altogether would leave no way back. */
const SHEET = 2 ** -20;

export function flat({ x, y, scale }: Flat, width: number, height: number, into: Matrix = new Float32Array(16)): Matrix {
  into.fill(0);
  into[0] = (2 * scale) / width;
  into[5] = (-2 * scale) / height;
  into[10] = -SHEET;
  into[12] = -x * into[0];
  into[13] = -y * into[5];
  into[15] = 1;
  return into;
}

export function orbit(pose: Orbit, width: number, height: number, into: Matrix = new Float32Array(16)): Matrix {
  const { target, distance, yaw, pitch, fov } = pose;
  const tall = 1 / Math.tan(fov / 2);
  const wide = (tall * height) / width;
  // Which way is right, up, and back to the camera. Up is how the way back turns as the pitch grows.
  const axes = [
    [Math.cos(yaw), 0, -Math.sin(yaw)],
    [-Math.sin(yaw) * Math.sin(pitch), -Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)],
    [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)],
  ];
  const [right, up, back] = axes;
  const [across, above, behind] = axes.map((axis) => axis[0] * target[0] + axis[1] * target[1] + axis[2] * target[2]);
  for (let i = 0; i < 3; i++) {
    into[i * 4] = wide * right[i];
    into[i * 4 + 1] = tall * up[i];
    into[i * 4 + 2] = into[i * 4 + 3] = -back[i];
  }
  into[12] = -wide * across;
  into[13] = -tall * above;
  into[15] = distance + behind;
  // Depth without a far end: -1 at the nearest distance, and never quite 1.
  into[14] = into[15] - 2 * NEAR * distance;
  return into;
}

/** Pixels that one unit of the world takes at distance one, whichever camera made the matrix. */
export const lensOf = (camera: Matrix, height: number) => (Math.hypot(camera[1], camera[5], camera[9]) * height) / 2;

function times(m: ArrayLike<number>, x: number, y: number, z: number): [number, number, number, number] {
  const row = (i: number) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i];
  return [row(0), row(1), row(2), row(3)];
}

/** Where a point of the world is on the screen, in pixels from the top left, and how deep: from -1 to 1 before the camera. */
export function project(camera: Matrix, width: number, height: number, [x, y, z]: Readonly<Point>): Point {
  const [across, up, depth, distance] = times(camera, x, y, z);
  return [((across / distance + 1) * width) / 2, ((1 - up / distance) * height) / 2, depth / distance];
}

/** The point of the world that is at this place on the screen, at a depth `project` gave: the way back. */
export function unproject(camera: Matrix, width: number, height: number, [x, y, depth]: Readonly<Point>): Point {
  const inverse = invert(camera);
  const place = [(2 * x) / width - 1, 1 - (2 * y) / height, depth, 1];
  const [px, py, pz, share] = [0, 1, 2, 3].map((i) => place.reduce((sum, value, k) => sum + inverse[k * 4 + i] * value, 0));
  return [px / share, py / share, pz / share];
}

/** Gauss and Jordan, always dividing by the largest number left in the column. */
function invert(camera: Matrix): Float64Array {
  const left = Float64Array.from(camera);
  const right = Float64Array.from({ length: 16 }, (_, i) => (i % 5 === 0 ? 1 : 0));
  // Numbers in a row of four here are a column of the matrix: the inverse is the same either way round.
  for (let at = 0; at < 4; at++) {
    let pivot = at;
    for (let i = at + 1; i < 4; i++) if (Math.abs(left[i * 4 + at]) > Math.abs(left[pivot * 4 + at])) pivot = i;
    const divisor = left[pivot * 4 + at];
    for (const side of [left, right]) {
      for (let k = 0; k < 4; k++) {
        const held = side[pivot * 4 + k];
        side[pivot * 4 + k] = side[at * 4 + k];
        side[at * 4 + k] = held / divisor;
      }
    }
    for (let i = 0; i < 4; i++) {
      const factor = i === at ? 0 : left[i * 4 + at];
      for (let k = 0; k < 4; k++) {
        left[i * 4 + k] -= factor * left[at * 4 + k];
        right[i * 4 + k] -= factor * right[at * 4 + k];
      }
    }
  }
  return right;
}
