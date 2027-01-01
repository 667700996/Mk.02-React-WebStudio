/**
 * # Field pointer
 *
 * The pointer as the simulation feels it: a vortex that fades in and out, and a wake that drags behind. Both are eased one frame at a
 * time, so a burst of events never produces a jolt. Kept apart from the loop because the trace page has to run the same motion ahead of
 * time.
 */

import type { FrameInput } from './backend.ts';

export type Pointer = FrameInput['pointer'];

export const restingPointer = (): Pointer => ({ x: 0.5, y: 0.5, strength: 0, vx: 0, vy: 0 });

/** What is left of the vortex under a pointer that rests: with all of it, every particle around would end up there after a while. */
const AT_REST = 0.3;
/** The speed from which on it turns with all its strength, in heights of the field a second, doubled as all of field space is. */
const BRISK = 0.4;

/** One frame of easing: strength follows whether the pointer is inside and how it moves, velocity dies away. */
export function easePointer(pointer: Pointer, inside: boolean, dt: number) {
  const stirred = Math.min(1, Math.hypot(pointer.vx, pointer.vy) / BRISK);
  pointer.strength += ((inside ? AT_REST + (1 - AT_REST) * stirred : 0) - pointer.strength) * (1 - Math.exp(-dt * 4));
  const drag = Math.exp(-dt * 3);
  pointer.vx *= drag;
  pointer.vy *= drag;
}

/**
 * Moves the pointer to a place in unit space, y up. `from` is where it was `elapsed` ms ago, or null when it has just come in.
 * Field-space velocity: unit space is stretched by the aspect ratio and doubled.
 */
export function movePointer(pointer: Pointer, x: number, y: number, from: { x: number; y: number } | null, elapsed: number, aspect: number) {
  if (from) {
    const seconds = Math.max(8, elapsed) / 1000;
    const vx = ((x - from.x) * aspect * 2) / seconds;
    const vy = ((y - from.y) * 2) / seconds;
    pointer.vx += (Math.max(-6, Math.min(6, vx)) - pointer.vx) * 0.5;
    pointer.vy += (Math.max(-6, Math.min(6, vy)) - pointer.vy) * 0.5;
  }
  pointer.x = x;
  pointer.y = y;
}
