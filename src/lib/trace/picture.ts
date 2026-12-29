/**
 * # Picture
 *
 * Why is this pixel that colour? The field's picture is never drawn afresh: each frame dims the one
 * before and lays the particles on top. So a pixel is the sum of what has crossed it, and its
 * explanation is a history. This module plays that history again for a small window of pixels, with
 * the site's own drawing shaders, and keeps every step.
 *
 * Between those shaders sits the part of a GPU that nobody programs: which pixels a point covers,
 * how a colour is laid over another, how a fraction becomes a byte. It is written out here in full,
 * and held to the pictures that real GPUs drew.
 */

import { look, pointSize, type FieldApi, type FieldColors } from '../field/backend.ts';
import { fadeFragment, pointsFragment, pointsVertex } from '../field/shaders.ts';
import { fade, points } from '../field/wgsl.ts';
import type { PixelWindow } from '../field/read.ts';
import { compileGlsl } from '../shader/glsl.ts';
import { interpret, type Run, type Trace } from '../shader/interpret.ts';
import type { Shader } from '../shader/ir.ts';
import { compileWgsl } from '../shader/wgsl.ts';
import type { Language } from './twin.ts';

type Rgba = readonly [number, number, number, number];

/** A frame as it was drawn: its particles after the update, and everything else the drawing used. */
export type DrawnFrame = {
  frame: number;
  state: Float32Array;
  dt: number;
  width: number;
  height: number;
  colors: FieldColors;
  opacity: number;
};

/** One thing that happened to a pixel. Colours are bytes, premultiplied by their alpha. */
export type PixelEvent = {
  frame: number;
  before: Rgba;
  after: Rgba;
  /** The particle that laid ink here, or null when the picture was dimmed. */
  particle: number | null;
  /** What this event's ink makes up of the ink there now, from 0 to 1. */
  share: number;
};

export type DrawingStage = 'fade' | 'vertex' | 'fragment';

export type Replay = {
  window: PixelWindow;
  /** The window as it should look now: rows from the top, four bytes each. */
  pixels: Uint8Array;
  /** What made the pixel that was asked about, in order, since it was last blank. */
  events: PixelEvent[];
};

/**
 * Frames to play again. A full byte dimmed sixty times a second is empty after 52 of them. New ink
 * can keep an older trace alive a while longer, but on this canvas not past 96: starting earlier
 * changed no pixel.
 */
export const MEMORY = 96;

/**
 * Corners are rounded to a grid within the pixel before a GPU decides what they cover. Hardware
 * has 256 steps, the software renderer SwiftShader 16. No API says which: WebGL's `SUBPIXEL_BITS`
 * answers 4 for an Apple GPU, whose pictures show 8.
 */
export type Raster = { api: FieldApi; steps: number };

export const GRID = 256;

const compiled: Partial<Record<Language, Record<DrawingStage, Shader>>> = {};

/** The drawing shaders, compiled on first use. */
export function drawingShaders(language: Language): Record<DrawingStage, Shader> {
  return (compiled[language] ??= language === 'glsl'
    ? { fade: compileGlsl(fadeFragment, 'fragment'), vertex: compileGlsl(pointsVertex, 'vertex'), fragment: compileGlsl(pointsFragment, 'fragment') }
    : { fade: compileWgsl(fade, 'fragmentMain'), vertex: compileWgsl(points, 'vertexMain'), fragment: compileWgsl(points, 'fragmentMain') });
}

/** What the renderers set before drawing, under the names each language gives it. */
export function drawingUniforms(language: Language, { dt, width, height, colors: { ink, accent }, opacity }: DrawnFrame): Record<string, number[]> {
  const size = pointSize(height);
  const decay = Math.pow(look.persistence, dt);
  return language === 'glsl'
    ? { u_decay: [decay], u_pointSize: [size], u_accentRatio: [look.accentRatio], u_ink: [...ink], u_accent: [...accent], u_opacity: [opacity] }
    : {
        decay: [decay, look.floor, 0, 0],
        'look.ink': [...ink, 1],
        'look.accent': [...accent, 1],
        'look.resolution': [width, height],
        'look.opacity': [opacity],
        'look.pointSize': [size],
        'look.accentRatio': [look.accentRatio],
      };
}

/** A fraction as the byte that stands for it. */
const byte = (value: number) => Math.floor(Math.min(1, Math.max(0, value)) * 255 + 0.5);

/** Premultiplied "over", as both renderers set it: the new colour, and what it lets through of the old. */
const over = (ink: readonly number[], under: Rgba): Rgba => {
  const through = 1 - ink[3];
  const [r, g, b, a] = under.map((value, k) => byte(ink[k] + (value / 255) * through));
  return [r, g, b, a];
};

/** A rectangle in pixels, y down. */
type Box = { left: number; right: number; top: number; bottom: number };

/** Whether the centre of pixel (`x`, `y`) is inside. A centre on an edge belongs to one side of it only. */
function covers({ left, right, top, bottom }: Box, x: number, y: number, api: FieldApi) {
  // WebGPU counts rows from the top and OpenGL from the bottom, so the edge that belongs differs.
  const inside = api === 'webgpu' ? y + 0.5 >= top && y + 0.5 < bottom : y + 0.5 > top && y + 0.5 <= bottom;
  return inside && x + 0.5 >= left && x + 0.5 < right;
}

/** The pixels of the window that a point covers, as places in its rows. */
function coveredBy(box: Box, { x, y, width, height }: PixelWindow, api: FieldApi) {
  const found: number[] = [];
  for (let row = Math.max(0, Math.floor(box.top) - y); row < height && row + y <= box.bottom; row++) {
    for (let column = Math.max(0, Math.floor(box.left) - x); column < width && column + x <= box.right; column++) {
      if (covers(box, column + x, row + y, api)) found.push(row * width + column);
    }
  }
  return found;
}

/** Where a particle's point lies, from the corners its vertex shader gives, or the centre and size. */
function boxOf(language: Language, run: (corner: number) => Run, { width, height }: DrawnFrame, { steps }: Raster): { box: Box; varyings: Run['outputs'] } | null {
  const place = ({ outputs: { position: [x, y, , w] } }: Run) => [((x / w + 1) / 2) * width, ((1 - y / w) / 2) * height] as const;
  const snap = (value: number) => Math.round(value * steps) / steps;
  const first = run(0);
  let [left, top, right, bottom] = [0, 0, 0, 0];
  if (language === 'glsl') {
    const [x, y] = place(first);
    // OpenGL drops a point whose centre is off the canvas, whole; a quad is cut off at the edge.
    if (x < 0 || y < 0 || x > width || y > height) return null;
    const half = first.outputs.size[0] / 2;
    [left, top, right, bottom] = [x - half, y - half, x + half, y + half];
  } else {
    // Corners 0 and 3 are opposite. All four carry the same alpha and accent, so nothing is interpolated.
    const [[x0, y0], [x1, y1]] = [place(first), place(run(3))];
    [left, top, right, bottom] = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
  }
  return { box: { left: snap(left), top: snap(top), right: snap(right), bottom: snap(bottom) }, varyings: first.outputs };
}

const runVertex = (language: Language, frame: DrawnFrame, index: number, corner: number, uniforms = drawingUniforms(language, frame)) =>
  interpret(drawingShaders(language).vertex, { uniforms, state: frame.state, index, inputs: { vertex: [corner] } });

const runFragment = (language: Language, frame: DrawnFrame, varyings: Run['outputs'], uniforms = drawingUniforms(language, frame)) =>
  interpret(drawingShaders(language).fragment, { uniforms, inputs: varyings });

/** The pass that dims, for the pixel (`x`, `y`), given what was there. */
function runFade(language: Language, frame: DrawnFrame, x: number, y: number, before: Rgba) {
  const { width, height } = frame;
  return interpret(drawingShaders(language).fade, {
    uniforms: drawingUniforms(language, frame),
    // The triangle covers the whole canvas and hands each pixel its own place. OpenGL's y goes up.
    inputs: { v_uv: [(x + 0.5) / width, 1 - (y + 0.5) / height].map(Math.fround), position: [x + 0.5, y + 0.5, 0, 1] },
    texture: { width, height, at: () => before.map((value) => Math.fround(value / 255)) },
  });
}

const BLANK: Rgba = [0, 0, 0, 0];

/** Dimming depends on nothing but the colour and the time step, so each colour is worked out once. */
const dimmed = new Map<string, Map<number, Rgba>>();

function dim(language: Language, frame: DrawnFrame): (before: Rgba) => Rgba {
  const name = `${language} ${frame.dt}`;
  const known = dimmed.get(name) ?? new Map<number, Rgba>();
  dimmed.set(name, known);
  return (before) => {
    const [r, g, b, a] = before;
    const key = r * 2 ** 24 + g * 2 ** 16 + b * 2 ** 8 + a;
    let after = known.get(key);
    if (!after) {
      const [red, green, blue, alpha] = runFade(language, frame, 0, 0, before).outputs.target.map(byte);
      known.set(key, (after = [red, green, blue, alpha]));
    }
    return after;
  };
}

/**
 * Draws the window again, frame by frame, from a blank canvas. `frames` are the latest ones in
 * order: at least `MEMORY` of them, or all there have been since the canvas was last cleared.
 */
export function replay(frames: DrawnFrame[], window: PixelWindow, asked: { x: number; y: number }, language: Language, raster: Raster, start: Rgba = BLANK): Replay {
  const pixels: Rgba[] = Array(window.width * window.height).fill(start);
  let events: PixelEvent[] = [];
  const target = (asked.y - window.y) * window.width + asked.x - window.x;

  for (const frame of frames) {
    const { state, width, height } = frame;
    const uniforms = drawingUniforms(language, frame);
    const fades = dim(language, frame);
    pixels.forEach((before, i) => {
      const after = fades(before);
      pixels[i] = after;
      if (i !== target || !before[3]) return;
      const kept = after[3] / before[3];
      events.push({ frame: frame.frame, before, after, particle: null, share: 0 });
      // Once blank, a pixel has no past.
      if (kept) events.forEach((event) => (event.share *= kept));
      else events = [];
    });

    // The vertex shader decides where a point lies; this only skips the ones that cannot come near.
    const reach = pointSize(height) + 0.5;
    for (let index = 0; index * 4 < state.length; index++) {
      const x = state[index * 4] * width;
      const y = (1 - state[index * 4 + 1]) * height;
      if (x < window.x - reach || x > window.x + window.width + reach || y < window.y - reach || y > window.y + window.height + reach) continue;
      const placed = boxOf(language, (corner) => runVertex(language, frame, index, corner, uniforms), frame, raster);
      if (!placed) continue;
      const covered = coveredBy(placed.box, window, raster.api);
      if (!covered.length) continue;
      // One colour for the whole point: nothing its fragments are given differs between them.
      const { target: ink } = runFragment(language, frame, placed.varyings, uniforms).outputs;
      for (const i of covered) {
        const before = pixels[i];
        pixels[i] = over(ink, before);
        if (i !== target) continue;
        events.forEach((event) => (event.share *= 1 - ink[3]));
        events.push({ frame: frame.frame, before, after: pixels[i], particle: index, share: ink[3] });
      }
    }
  }

  const ink = events.reduce((sum, event) => sum + event.share, 0);
  for (const event of events) event.share = ink ? event.share / ink : 0;
  return { window, pixels: Uint8Array.from(pixels.flat()), events };
}

/** Runs one stage of one event again, this time to be read: the same inputs, with the trace. */
export function explain({ particle, before }: PixelEvent, frame: DrawnFrame, asked: { x: number; y: number }, stage: DrawingStage, language: Language): Trace {
  if (particle === null) return runFade(language, frame, asked.x, asked.y, before).trace;
  const vertex = runVertex(language, frame, particle, 0);
  return stage === 'vertex' ? vertex.trace : runFragment(language, frame, vertex.outputs).trace;
}

export type PictureAgreement = { pixels: number; /** Pixels with ink on either side. */ lit: number; identical: number; /** Largest difference of any channel, of 255. */ worst: number };

export function comparePictures(a: Uint8Array, b: Uint8Array): PictureAgreement {
  let [lit, identical, worst] = [0, 0, 0];
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] || b[i + 3]) lit += 1;
    let difference = 0;
    for (let k = i; k < i + 4; k++) difference = Math.max(difference, Math.abs(a[k] - b[k]));
    if (!difference) identical += 1;
    worst = Math.max(worst, difference);
  }
  return { pixels: a.length / 4, lit, identical, worst };
}
