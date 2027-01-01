/**
 * # Asking a pixel
 *
 * The last frames are kept, so that a pixel can be asked how it came by its colour. Its history is played again by the drawing shaders
 * (see `picture.ts`), and the same pixels are read from the GPU. Every event of that history can then be followed through the four shaders
 * that had a part in it, down to the step that moved the particle there.
 */

import type { FieldApi } from '../field/backend.ts';
import type { PixelWindow } from '../field/read.ts';
import { interpret, type Trace } from '../shader/interpret.ts';
import type { Place, Present } from './clock.ts';
import type { Law } from './law.ts';
import { explain, GRID, MEMORY, replay, type DrawingStage, type DrawnFrame, type PixelEvent, type Replay } from './picture.ts';
import { compileField, uniformsFor, type StepInput } from './twin.ts';

/** Pixels to a side of the window around the one that is asked about: odd, so that it has a middle. */
const ASKED = 11;

/** A frame with the input that led to it and the flow that was in force, if that was not the site's own. */
export type Kept = DrawnFrame & { input: StepInput; law: Law | null };

/** A step of a pixel's making: the four shaders, in the order they run. */
export type PixelStage = 'update' | DrawingStage;

export type PixelReport = Replay & {
  frame: number;
  x: number;
  y: number;
  place: Place;
  /** The same window as the GPU has it, or what stands in for one. Null when it cannot be read. */
  gpu: Promise<Uint8Array | null>;
  /** One shader's part in one event, or null when that frame is no longer known. */
  trace(event: PixelEvent, stage: PixelStage): Trace | null;
};

/** The latest frames, oldest first. */
export function createHistory() {
  const frames: Kept[] = [];
  return {
    frames,
    clear: () => void (frames.length = 0),
    /** Keeps a frame, in the memory of one that no pixel remembers any more. */
    keep(particles: Float32Array, drawn: Omit<Kept, 'state'>) {
      if (frames.length && (frames[0].width !== drawn.width || frames[0].height !== drawn.height)) frames.length = 0; // Resizing cleared the canvas.
      const state = frames.length < MEMORY ? new Float32Array(particles.length) : frames.shift()!.state;
      state.set(particles);
      frames.push({ ...drawn, state });
    },
  };
}

/**
 * How the pixel at a place came by its colour, or the nearest one that has any. `followed` and `any` are where a particle is.
 * `picture`: reads a window of the newest frame.
 */
export function askPixel(
  kept: readonly Kept[],
  at: Place | 'followed' | 'any',
  { twin: { language, shader }, active, picked }: Readonly<Present>,
  { api, law, picture }: { api: FieldApi; law: Law | null; picture(window: PixelWindow, frame: number): Promise<Uint8Array | null> },
): PixelReport {
  const frames = [...kept];
  const now = frames.at(-1)!;
  // Of many particles one is surely past its first moments, when it has laid down next to nothing.
  const tried = Array.from({ length: at === 'any' ? 50 : 0 }, () => Math.floor(Math.random() * active));
  const index = tried.find((i) => now.state[i * 4 + 2] > 0.2 && now.state[i * 4 + 2] < 0.8) ?? picked;
  const place = typeof at === 'string' ? { x: now.state[index * 4], y: now.state[index * 4 + 1] } : at;
  const within = (value: number, size: number) => Math.max(0, Math.min(size - 1, Math.floor(value * size)));
  let asked = { x: within(place.x, now.width), y: within(1 - place.y, now.height) };
  const window: PixelWindow = {
    x: Math.max(0, Math.min(now.width - ASKED, asked.x - (ASKED - 1) / 2)),
    y: Math.max(0, Math.min(now.height - ASKED, asked.y - (ASKED - 1) / 2)),
    width: Math.min(ASKED, now.width),
    height: Math.min(ASKED, now.height),
  };
  const play = () => replay(frames, window, asked, language, { api, steps: GRID });
  let answer = play();
  if (!answer.events.length) {
    // Most of the picture is blank paper, and nobody aims at a pixel exactly: take the nearest with ink.
    const off = ({ x, y }: Place) => Math.hypot(x - asked.x, y - asked.y);
    const [nearest] = Array.from({ length: answer.pixels.length / 4 }, (_, i) => ({ x: window.x + (i % window.width), y: window.y + Math.floor(i / window.width) }))
      .filter((_, i) => answer.pixels[i * 4 + 3])
      .sort((a, b) => off(a) - off(b));
    if (nearest) {
      asked = nearest;
      answer = play();
    }
  }
  return {
    ...answer,
    ...asked,
    place: { x: (asked.x + 0.5) / now.width, y: 1 - (asked.y + 0.5) / now.height },
    frame: now.frame,
    gpu: picture(window, now.frame),
    trace(event, stage) {
      const at = frames.findIndex((frame) => frame.frame === event.frame);
      if (at < 0) return null;
      if (event.particle === null || stage !== 'update') return explain(event, frames[at], asked, stage === 'update' ? 'fade' : stage, language);
      if (!at) return null;
      // The flow that moved it, which another may have replaced since.
      const own = frames[at].law === law ? shader : (frames[at].law?.shader[language] ?? compileField(language));
      return interpret(own, { uniforms: uniformsFor(language, frames[at].input), state: frames[at - 1].state, index: event.particle }).trace;
    },
  };
}
