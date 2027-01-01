/**
 * # Field protocol
 *
 * The page and the renderer speak only in these messages, whether a worker boundary separates them or not. Each side is a discriminated
 * union, so a handler that forgets a case fails to type-check rather than failing silently at runtime.
 */

import type { FieldApi, Simulation } from './backend.ts';

export type RGB = [number, number, number];

export type FieldTheme = { ink: RGB; accent: RGB };

/** CSS pixels and the device pixel ratio; the renderer chooses its own resolution from these. */
export type FieldSize = { width: number; height: number; dpr: number };

export type FieldInit = {
  size: FieldSize;
  theme: FieldTheme;
  reducedMotion: boolean;
  tier: number;
  /** Force a backend: the last resort does it, and `?field=webgl2` in the URL, for comparison and debugging. */
  prefer?: FieldApi;
  /** Another flow than the site's own, from a link. */
  simulation?: Simulation;
};

export type ToField =
  | ({ type: 'init'; canvas: OffscreenCanvas } & FieldInit)
  | { type: 'resize'; size: FieldSize }
  /** Pointer position in the field's own box, 0 → 1 from the top left; `inside` false when it leaves. */
  | { type: 'pointer'; x: number; y: number; inside: boolean }
  | { type: 'theme'; theme: FieldTheme }
  | { type: 'motion'; reduced: boolean }
  | { type: 'visible'; visible: boolean }
  /** Another flow from now on, in both languages. Of two that overlap, only the one with the higher turn counts. */
  | { type: 'flow'; turn: number; simulation: Simulation }
  | { type: 'dispose' };

export type FieldThread = 'worker' | 'main';

export type FieldStats = {
  thread: FieldThread;
  api: FieldApi;
  fps: number;
  /** 95th-percentile frame interval over the last report, ms. */
  frameP95: number;
  /** GPU time per frame from timer queries, ms; null where the extension is unavailable. Without a GPU, the time it all takes. */
  gpuMs: number | null;
  particles: number;
  tier: number;
  tierCount: number;
  /** Drawing-buffer size in device pixels. */
  resolution: readonly [number, number];
  /** Display refresh interval the governor has learned, ms. */
  refresh: number;
  running: boolean;
};

export type FromField =
  /** Whether the flow of this turn is in force. One that was overtaken gets no answer. */
  | { type: 'flow'; turn: number; taken: boolean }
  /** `guest`: the flow that came with the link is in force. */
  | { type: 'ready'; api: FieldApi; gpuTimer: boolean; capacity: number; guest?: boolean }
  | { type: 'stats'; stats: FieldStats }
  | { type: 'tier'; tier: number; reason: 'overrun' | 'headroom' }
  | { type: 'unsupported'; reason: string }
  /** The GPU context is gone for good. This canvas is spent; a fresh one may still work. */
  | { type: 'failed'; api: FieldApi };

/** Compile-time exhaustiveness: a `switch` that misses a case leaves `value` not `never`. */
export function unreachable(value: never): never {
  throw new Error(`Unhandled field message: ${JSON.stringify(value)}`);
}
