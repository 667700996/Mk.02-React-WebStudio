/**
 * # The loupe
 *
 * Shows a small part of a picture over the whole canvas, by telling the shader that its pixels lie
 * closer together. It does so twice: once in 32 bits, as the shader was written, and once in pairs
 * of floats. Side by side they show how much of what is seen down there is the shader's own.
 *
 * A place is a share of the picture, from 0 to 1, as a JavaScript number. Its 53 bits are enough
 * for the 48 that the GPU gets.
 */

import { invocationFor, type Moment } from '../shader/fragment.ts';
import type { Invocation } from '../shader/interpret.ts';
import type { Fragment } from '../shader/ir.ts';

/** What part of the picture is seen: its middle, and its size as a share of the whole. */
export type Part = { x: number; y: number; scale: number };
export const WHOLE: Part = { x: 0.5, y: 0.5, scale: 1 };
/** As close as one can go: below this, 48 bits begin to run out as well. */
export const CLOSEST = 2 ** -32;

const f32 = Math.fround;
/** A number as the two floats that a GPU gets. */
const halves = (value: number): [number, number] => [f32(value), f32(value - f32(value))];

/** The part that is seen from so many times as close, or as far. The point at a place of the canvas stays where it is. */
export function closer({ x, y, scale }: Part, by: number, across = 0.5, up = 0.5): Part {
  const next = Math.min(1, Math.max(CLOSEST, scale / by));
  // Nothing beyond the edge of the picture: the shader was not asked to have anything there.
  const inside = (middle: number) => Math.min(1 - next / 2, Math.max(next / 2, middle));
  return { x: inside(x + (across - 0.5) * (scale - next)), y: inside(y + (up - 0.5) * (scale - next)), scale: next };
}

/** The part of a given size whose middle is at a place of this one. */
export function around(part: Part, scale: number, across: number, up: number): Part {
  const { x, y } = pictured(part, across, up);
  return closer({ x, y, scale }, 1);
}

/** Where a place of the canvas lies on the picture, and the other way round. */
export const pictured = ({ x, y, scale }: Part, across: number, up: number) => ({ x: x + (across - 0.5) * scale, y: y + (up - 0.5) * scale });
export const seenAt = ({ x, y, scale }: Part, { x: across, y: up }: { x: number; y: number }) => ({ x: (across - x) / scale + 0.5, y: (up - y) / scale + 0.5 });

/** The way from one part to another. It grows by the same factor all along, towards one place that stands still. */
export function onTheWay(from: Part, to: Part, t: number): Part {
  if (t >= 1) return to;
  const scale = from.scale * (to.scale / from.scale) ** t;
  const share = from.scale === to.scale ? t : (from.scale - scale) / (from.scale - to.scale);
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, scale };
}

/** What the shader is told, for a picture of so many pixels. */
export function uniformsOf({ x, y, scale }: Part, width: number, height: number) {
  return { middle: [...halves(x * width), ...halves(y * height)], step: [f32(scale), width / 2, height / 2] };
}

/** Where a pixel lies, to 32 bits, as the GPU works it out, or as it should be. */
export function placeOf(part: Part, width: number, height: number, [x, y]: readonly [number, number], exact: boolean): [number, number] {
  const { middle, step: [scale, across, up] } = uniformsOf(part, width, height);
  const far = [x + 0.5 - across, y + 0.5 - up];
  return [0, 1].map((i) => (exact ? middle[2 * i] + middle[2 * i + 1] + far[i] * scale : f32(middle[2 * i] + f32(far[i] * scale)))) as [number, number];
}

/** What the interpreter is given for a pixel under the loupe. */
export function invocationThrough(fragment: Fragment, moment: Moment, part: Part, pixel: readonly [number, number], exact: boolean): Invocation {
  const place = placeOf(part, moment.width, moment.height, pixel, exact);
  const { uniforms } = invocationFor(fragment, moment, 0, 0);
  // A GPU gets the time in 32 bits, whatever it computes with afterwards.
  return { uniforms: Object.fromEntries(Object.entries(uniforms).map(([name, value]) => [name, value.map(f32)])), inputs: { place: [...place, 0.5, 1], corner: place } };
}

/** How many columns of a picture still have a place of their own in 32 bits. In 48 all of them have, however close. */
export const placesIn = (part: Part, width: number) => new Set(Array.from({ length: width }, (_, x) => placeOf(part, width, width, [x, 0], false)[0])).size;
