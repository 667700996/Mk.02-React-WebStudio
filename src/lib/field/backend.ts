/**
 * # Field backend
 *
 * The contract every renderer meets. The loop, the governor and the page speak only to this
 * interface, so what lies underneath — WebGPU compute, WebGL2 transform feedback, or no GPU at
 * all — is a detail chosen at runtime, not a fork in the code.
 */

/** `wasm` is no API of the GPU's but this site's own stand-in for one: see `software.ts`. */
export type FieldApi = 'webgpu' | 'webgl2' | 'wasm';

export type FieldColors = { ink: [number, number, number]; accent: [number, number, number] };

export type FrameInput = {
  time: number;
  dt: number;
  pointer: { x: number; y: number; strength: number; vx: number; vy: number };
  /** More frames follow at once, so nobody will see this one: it need not reach the screen. */
  unseen?: boolean;
};

/** The program that moves the particles, in each API's language. The site ships one; a visitor may write another. */
export type Simulation = { wgsl: string; glsl: string };

/** What the latest frame left on the GPU, particles and picture, for whoever wants to copy it: see `read.ts`. */
export type FrameContents = { frame: number } & (
  | { gl: WebGL2RenderingContext; buffer: WebGLBuffer; trail: WebGLFramebuffer }
  | { device: GPUDevice; buffer: GPUBuffer; trail: GPUTexture }
);

/** `restored`: a lost GPU context was rebuilt, with a blank canvas. `failed`: it never will be. */
export type FieldRendererEvent = 'restored' | 'failed';

export interface FieldRenderer {
  readonly api: FieldApi;
  /** Particles allocated; the drawn count may be any number up to this. */
  readonly capacity: number;
  /** Whether frames can be timed on the GPU itself. */
  readonly gpuTimer: boolean;
  /** True while the GPU context is lost and being restored. */
  readonly lost: boolean;
  /** Called when the GPU context comes back, or is given up for good. */
  watch(listener: (event: FieldRendererEvent) => void): void;
  readonly count: number;
  /** Drawing-buffer size in device pixels. */
  readonly resolution: readonly [number, number];
  /** Largest drawing-buffer side the device accepts, in pixels. */
  readonly maxDimension: number;
  setCount(count: number): void;
  setColors(colors: FieldColors): void;
  /** Ink deposited per particle per frame, 0 → 1. */
  setOpacity(opacity: number): void;
  resize(width: number, height: number): void;
  /** Simulates one step and draws it. Returns the latest time that the GPU, or its stand-in, took in ms, when measurable. */
  frame(input: FrameInput): number | null;
  /** Compiles another simulation, and resolves to the switch that puts it in force between two frames. */
  prepare(simulation: Simulation): Promise<() => void>;
  /** Puts another picture in place of the last: red, green, blue and alpha, the colours multiplied by it, rows from the top. */
  setPicture?(pixels: Uint8Array): void;
  /** The latest frame's particles and picture. Null while the context is lost, or without a GPU that holds them. */
  contents(): FrameContents | null;
  dispose(): void;
}

/** Shared tuning, so both backends draw the same picture. */
export const look = {
  /** Fraction of trail brightness that survives one second. Applied per frame as decay^dt. */
  persistence: 0.1,
  /** Share of particles drawn in the accent colour. */
  accentRatio: 0.006,
  /** Subtracted from every trail texel each frame, so 8-bit trails always decay to zero. */
  floor: 1.5 / 255,
} as const;

/** The byte that stands for a fraction, rounded the way 32-bit arithmetic does it. */
export const byte = (value: number) => Math.floor(Math.fround(Math.fround(Math.fround(Math.min(1, Math.max(0, value))) * 255) + 0.5));

/** Point size in device pixels: one pixel per 900 of height, so the grain survives high DPR. */
export const pointSize = (height: number) => Math.max(1, Math.round(height / 900));

/**
 * Rounds a requested drawing-buffer size and scales it down, aspect intact, until both sides
 * fit the device's limit. A 100vw canvas at 2× on an ultrawide panel can exceed 8,192 pixels;
 * older GPUs cap textures at 4,096.
 */
export function fitWithin(width: number, height: number, limit: number): [number, number] {
  const scale = Math.min(1, limit / Math.max(width, height, 1));
  return [Math.max(1, Math.min(limit, Math.round(width * scale))), Math.max(1, Math.min(limit, Math.round(height * scale)))];
}
