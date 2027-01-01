/**
 * # The clock of a trace session
 *
 * The GPU and the twin can only be compared if both are given the same: the same time, the same length of step, the same pointer. So a
 * session has one record of the present, and its parts read from it. What the next step will be given is known before it is played, for
 * only the visitor could change it, and they are taken to do nothing.
 */

import type { FieldRenderer } from '../field/backend.ts';
import { easePointer, type Pointer } from '../field/pointer.ts';
import type { StepInput, Twin } from './twin.ts';

export const STEP = 1 / 60;
/** Steps from one reading of the GPU to the next: two readings a second. */
export const READ_EVERY = 30;

/** A stretch of time to come, or gone: in frames as long as they can be counted. */
export const sayFrames = (frames: number) => (frames < 30 ? `${frames} frame${frames === 1 ? '' : 's'}` : `${(frames * STEP).toFixed(1)}\u{a0}s`);

/** A place in unit space, y up. */
export type Place = { x: number; y: number };

export type Present = {
  gpu: FieldRenderer | null;
  twin: Twin;
  time: number;
  frame: number;
  /** What led to the frame on show, and the particles before it. */
  latest: StepInput | null;
  before: Float32Array;
  /** How many particles the twin keeps up with, and which of them is followed. */
  active: number;
  picked: number;
  pointer: Pointer;
  inside: boolean;
  width: number;
  height: number;
  running: boolean;
  disposed: boolean;
};

/** What the next step will be given, if the visitor does nothing. */
export function upcoming({ gpu, time, frame, before, pointer, inside, width, height }: Present): StepInput {
  const next = { ...pointer };
  easePointer(next, inside, STEP);
  const aspect = gpu ? gpu.resolution[0] / gpu.resolution[1] : width / height;
  return { time: time + STEP, dt: STEP, aspect, frame: frame + 1, count: before.length / 4, pointer: next };
}

/** The next frame begins. */
export function enter(now: Present): StepInput {
  const input = upcoming(now);
  Object.assign(now.pointer, input.pointer);
  Object.assign(now, { latest: input, time: input.time, frame: input.frame });
  now.before.set(now.twin.state);
  return input;
}

/** Calls `step` sixty times a second at most, for as long as it is let run. */
export function createClock(now: Present, step: () => void) {
  let handle = 0;
  let last = 0;
  const tick = (at: number) => {
    handle = requestAnimationFrame(tick);
    // A fixed step on any display: 120 Hz panels skip every other callback, slow ones run slow.
    if (at - last < 1000 * STEP - 2) return;
    last = at;
    step();
  };
  return {
    start() {
      now.running = true;
      handle = requestAnimationFrame(tick);
    },
    stop() {
      now.running = false;
      cancelAnimationFrame(handle);
    },
  };
}
