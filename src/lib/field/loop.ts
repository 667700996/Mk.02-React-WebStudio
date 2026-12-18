/**
 * # Field loop
 *
 * Owns time. It turns protocol messages into renderer calls, drives frames from
 * `requestAnimationFrame` (available inside workers too), feeds every frame interval to the
 * quality governor, and reports what it measured. It has no idea which thread it is on —
 * the worker entry and the main-thread fallback both hand it a canvas and a way to reply.
 */

import { createGovernor, tiers } from './governor';
import type { FieldInit, FieldSize, FieldStats, FieldThread, FromField, ToField } from './protocol';
import { unreachable } from './protocol';
import { createFieldRenderer } from './renderer';

type Scope = {
  requestAnimationFrame?: (callback: FrameRequestCallback) => number;
  cancelAnimationFrame?: (handle: number) => void;
};

/** Steps simulated for the still image shown under reduced motion: enough for trails to form. */
const STILL_STEPS = 180;
const REPORT_EVERY = 500;
const MAX_DPR = 2;
/** 16,384 particles over a 1440 × 900 hero: the density the ink was tuned at. */
const REFERENCE_DENSITY = 16_384 / (1440 * 900);

export function runField(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  init: FieldInit,
  emit: (message: FromField) => void,
  thread: FieldThread,
) {
  const scope = globalThis as Scope;
  const raf = scope.requestAnimationFrame?.bind(globalThis) ?? ((callback: FrameRequestCallback) => setTimeout(() => callback(performance.now()), 16) as unknown as number);
  const caf = scope.cancelAnimationFrame?.bind(globalThis) ?? ((handle: number) => clearTimeout(handle));

  let renderer: ReturnType<typeof createFieldRenderer>;
  try {
    renderer = createFieldRenderer(canvas, tiers[tiers.length - 1].particles);
  } catch (error) {
    emit({ type: 'unsupported', reason: error instanceof Error ? error.message : String(error) });
    return { handle: () => {} };
  }
  if (!renderer) {
    emit({ type: 'unsupported', reason: 'WebGL2 is unavailable.' });
    return { handle: () => {} };
  }
  const gl = renderer;

  const governor = createGovernor({ tierCount: tiers.length, initial: init.tier });
  let size: FieldSize = init.size;
  let reduced = init.reducedMotion;
  let visible = false;
  let frame = 0;
  let last = 0;
  let time = Math.random() * 1000; // Start somewhere new in the field each visit.
  let gpuMs: number | null = null;

  // The pointer is eased in the loop, so a burst of events never produces a jolt.
  const pointer = { x: 0.5, y: 0.5, strength: 0, vx: 0, vy: 0 };
  let pointerTarget = 0;
  let lastPointer: { x: number; y: number; at: number } | null = null;

  // Stats for the current report window.
  let windowStart = 0;
  let windowIntervals: number[] = [];

  /**
   * Trails are a sum of deposits, so how dark the field reads depends on particles per unit of
   * screen, not on the particle count. Ink per particle falls as density^¾ rises — between keeping
   * total ink constant (exponent 1) and letting finer grain read slightly richer — so a phone and a
   * desktop, or the lowest tier and the highest, show the same quiet image at different grain.
   */
  const applyInk = () => {
    const area = Math.max(1, size.width * size.height);
    const density = tiers[governor.tier].particles / area;
    gl.setOpacity(Math.min(0.2, 0.11 * Math.pow(REFERENCE_DENSITY / density, 0.75)));
  };

  const applySize = () => {
    const scale = tiers[governor.tier].scale * Math.min(size.dpr, MAX_DPR);
    gl.resize(size.width * scale, size.height * scale);
    applyInk();
  };

  const applyTier = () => {
    gl.setCount(tiers[governor.tier].particles);
    applySize();
  };

  const report = () => {
    const sorted = [...windowIntervals].sort((a, b) => a - b);
    const elapsed = Math.max(1, performance.now() - windowStart);
    const stats: FieldStats = {
      thread,
      fps: windowIntervals.length ? (windowIntervals.length * 1000) / elapsed : 0,
      frameP95: sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0,
      gpuMs,
      particles: gl.count,
      tier: governor.tier,
      tierCount: tiers.length,
      resolution: gl.resolution,
      refresh: governor.refresh,
      running: frame !== 0,
    };
    emit({ type: 'stats', stats });
    windowStart = performance.now();
    windowIntervals = [];
  };

  const tick = (now: number) => {
    frame = raf(tick);
    const interval = now - last;
    last = now;
    // Clamp: after a stall, resume smoothly instead of teleporting every particle.
    const dt = Math.min(interval / 1000, 1 / 20);
    time += dt;

    pointer.strength += (pointerTarget - pointer.strength) * (1 - Math.exp(-dt * 4));
    const drag = Math.exp(-dt * 3);
    pointer.vx *= drag;
    pointer.vy *= drag;

    const measured = gl.frame({ time, dt, pointer });
    if (measured !== null) gpuMs = measured;

    windowIntervals.push(interval);
    const decision = governor.sample(interval, now, gpuMs);
    if (decision) {
      applyTier();
      emit({ type: 'tier', ...decision });
    }
    if (now - windowStart >= REPORT_EVERY) report();
  };

  const start = () => {
    if (frame || reduced || !visible) return;
    last = performance.now();
    windowStart = last;
    windowIntervals = [];
    frame = raf((now) => {
      last = now;
      tick(now);
    });
  };

  const stop = () => {
    if (!frame) return;
    caf(frame);
    frame = 0;
    report();
  };

  /** Reduced motion still deserves the picture — one frozen moment of the flow, rendered once. */
  const still = () => {
    const calm = { x: 0.5, y: 0.5, strength: 0, vx: 0, vy: 0 };
    for (let i = 0; i < STILL_STEPS; i++) gl.frame({ time: time + i / 60, dt: 1 / 60, pointer: calm });
    report();
  };

  applyTier();
  gl.setColors(init.theme);
  emit({ type: 'ready', gpuTimer: gl.gpuTimer, capacity: gl.capacity });
  if (reduced) still();

  return {
    handle(message: ToField) {
      switch (message.type) {
        case 'init':
          return; // Handled by the entry point.
        case 'resize':
          size = message.size;
          applySize();
          if (reduced) still();
          return;
        case 'pointer': {
          const now = performance.now();
          const x = message.x;
          const y = 1 - message.y; // DOM y grows downward; GL y grows upward.
          if (lastPointer && message.inside) {
            const elapsed = Math.max(8, now - lastPointer.at) / 1000;
            // Field-space velocity: unit space is stretched by the aspect ratio and doubled.
            const aspect = size.width / Math.max(1, size.height);
            const vx = ((x - lastPointer.x) * aspect * 2) / elapsed;
            const vy = ((y - lastPointer.y) * 2) / elapsed;
            pointer.vx += (Math.max(-6, Math.min(6, vx)) - pointer.vx) * 0.5;
            pointer.vy += (Math.max(-6, Math.min(6, vy)) - pointer.vy) * 0.5;
          }
          pointer.x = x;
          pointer.y = y;
          pointerTarget = message.inside ? 1 : 0;
          lastPointer = message.inside ? { x, y, at: now } : null;
          return;
        }
        case 'theme':
          gl.setColors(message.theme);
          if (reduced) still();
          return;
        case 'motion':
          reduced = message.reduced;
          if (reduced) {
            stop();
            still();
          } else start();
          return;
        case 'visible':
          visible = message.visible;
          if (visible) start();
          else stop();
          return;
        case 'dispose':
          stop();
          gl.dispose();
          return;
        default:
          unreachable(message);
      }
    },
  };
}

export type FieldController = ReturnType<typeof runField>;
