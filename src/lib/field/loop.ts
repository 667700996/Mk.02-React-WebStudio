/**
 * # Field loop
 *
 * Owns time. It turns protocol messages into renderer calls, drives frames from `requestAnimationFrame` (available inside workers too),
 * feeds every frame interval to the quality governor, and reports what it measured. It has no idea which thread it is on, nor which GPU
 * API it is drawing with — the worker entry and the main-thread fallback both hand it a canvas and a way to reply, and the backend is
 * chosen behind an interface.
 *
 * Its dependencies — the renderer factory and the frame scheduler — are injectable, so the whole message-handling state machine runs in
 * Node under test with a fake GPU and a fake clock.
 */

import type { FieldRenderer, Simulation } from './backend.ts';
import { createGovernor, tiers } from './governor.ts';
import type { FieldInit, FieldSize, FieldStats, FieldThread, FromField, ToField } from './protocol.ts';
import { unreachable } from './protocol.ts';
import { easePointer, movePointer, restingPointer } from './pointer.ts';
import { createRenderer } from './select.ts';

export type Scheduler = {
  request: (callback: (now: number) => void) => number;
  cancel: (handle: number) => void;
  now: () => number;
};

type Scope = {
  requestAnimationFrame?: (callback: FrameRequestCallback) => number;
  cancelAnimationFrame?: (handle: number) => void;
};

/** `requestAnimationFrame` where the scope has it — windows and modern workers — else a 60 Hz timer. */
function platformScheduler(): Scheduler {
  const scope = globalThis as Scope;
  return {
    request: scope.requestAnimationFrame?.bind(globalThis) ??
      ((callback) => setTimeout(() => callback(performance.now()), 16) as unknown as number),
    cancel: scope.cancelAnimationFrame?.bind(globalThis) ?? ((handle) => clearTimeout(handle)),
    now: () => performance.now(),
  };
}

export type FieldDependencies = {
  createRenderer?: (canvas: HTMLCanvasElement | OffscreenCanvas, capacity: number, prefer?: FieldInit['prefer']) => Promise<FieldRenderer | null>;
  scheduler?: Scheduler;
};

/** Steps simulated for the still image shown under reduced motion: enough for trails to form. */
const STILL_STEPS = 180;
const REPORT_EVERY = 500;
/** A still that takes longer than this, in ms, makes do with fewer steps: a slow processor and a heavy flow. */
const STILL_LIMIT = 1500;
/** Without a GPU: below this many milliseconds a frame it is motion, above it a slide show, and the field rests. */
const SLIDE_SHOW = 60;
/** After a context is rebuilt, frames must still be arriving this long later, in ms. */
const PROBATION = 1000;
const MAX_DPR = 2;
/** 16,384 particles over a 1440 × 900 hero: the density the ink was tuned at. */
const REFERENCE_DENSITY = 16_384 / (1440 * 900);

export function runField(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  init: FieldInit,
  emit: (message: FromField) => void,
  thread: FieldThread,
  dependencies: FieldDependencies = {},
) {
  const scheduler = dependencies.scheduler ?? platformScheduler();
  const capacity = tiers[tiers.length - 1].particles;
  // Backends are created asynchronously (WebGPU must first be granted a device). Messages that
  // arrive meanwhile are queued and replayed in order, so the page never has to wait.
  let controller: { handle(message: ToField): void } | null = null;
  const queue: ToField[] = [];
  let disposed = false;

  const create = dependencies.createRenderer ?? createRenderer;

  create(canvas, capacity, init.prefer)
    .then(async (renderer) => {
      if (!renderer) {
        emit({ type: 'unsupported', reason: 'Neither WebGPU nor WebGL2 is available.' });
        return;
      }
      // A flow that this GPU refuses leaves the site's own in force.
      const guest = init.simulation && (await renderer.prepare(init.simulation).then((commit) => (commit(), true), () => false));
      if (disposed) {
        renderer.dispose();
        return;
      }
      controller = drive(renderer, init, Boolean(guest), emit, thread, scheduler);
      queue.splice(0).forEach((message) => controller!.handle(message));
    })
    .catch((error: unknown) => emit({ type: 'unsupported', reason: error instanceof Error ? error.message : String(error) }));

  return {
    handle(message: ToField) {
      if (message.type === 'dispose') disposed = true;
      if (controller) controller.handle(message);
      else queue.push(message);
    },
  };
}

function drive(gl: FieldRenderer, init: FieldInit, guest: boolean, emit: (message: FromField) => void, thread: FieldThread, scheduler: Scheduler) {
  const raf = scheduler.request;
  const caf = scheduler.cancel;
  const performance = { now: scheduler.now };

  // Without a GPU the lowest tier is the safe one to begin at. A still is made once, so it may be one finer.
  const alone = gl.api === 'wasm';
  const governor = createGovernor({ tierCount: tiers.length, initial: alone ? Math.min(init.tier, init.reducedMotion ? 1 : 0) : init.tier });
  let size: FieldSize = init.size;
  let reduced = init.reducedMotion;
  let visible = false;
  let frame = 0;
  let last = 0;
  let time = Math.random() * 1000; // Start somewhere new in the field each visit.
  let gpuMs: number | null = null;
  let cost = 0; // The same without a GPU, smoothed: what the processor is kept busy for.
  let resting = false; // It took too long even at the lowest tier. The last picture stays.
  let drawn = false; // Whether the canvas holds a picture yet.

  const pointer = restingPointer();
  let pointerInside = false;
  let lastPointer: { x: number; y: number; at: number } | null = null;

  // Stats for the current report window.
  let windowStart = 0;
  let windowIntervals: number[] = [];

  /**
   * Trails are a sum of deposits, so how dark the field reads depends on particles per unit of screen, not on the particle count. Ink per
   * particle falls as density^¾ rises — between keeping total ink constant (exponent 1) and letting finer grain read slightly richer — so
   * a phone and a desktop, or the lowest tier and the highest, show the same quiet image at different grain.
   */
  const applyInk = () => {
    const area = Math.max(1, size.width * size.height);
    const density = tiers[governor.tier].particles / area;
    gl.setOpacity(Math.min(0.34, 0.2 * Math.pow(REFERENCE_DENSITY / density, 0.75)));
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
      api: gl.api,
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
    // A processor has other things to do than a backdrop: at least half of the time it is left alone.
    if (alone && interval > 0 && interval < cost * 2 - 1) return;
    last = now;
    // Clamp: after a stall, resume smoothly instead of teleporting every particle.
    const dt = Math.min(interval / 1000, 1 / 20);
    time += dt;

    easePointer(pointer, pointerInside, dt);

    const measured = gl.frame({ time, dt, pointer });
    drawn = true;
    if (gl.lost) return; // On time and empty: such frames say nothing about a tier.
    if (measured !== null) gpuMs = measured;
    if (alone && measured !== null) cost += (measured - cost) * 0.1;

    windowIntervals.push(interval);
    // Its time counts double, so that no tier is tried that would need the other half.
    const decision = governor.sample(interval, now, alone ? cost * 2 : gpuMs);
    if (decision) {
      applyTier();
      emit({ type: 'tier', ...decision });
    }
    if (now - windowStart >= REPORT_EVERY) report();
    if (alone && governor.tier === 0 && cost > SLIDE_SHOW) {
      resting = true;
      stop();
    }
  };

  // A rebuilt context can look healthy and still be dead: after a GPU process crash Chrome 159
  // delivers two or three more frames to a WebGPU worker canvas, then none, with no error. So a
  // restore counts only once frames keep coming.
  let unproven = false;
  let probation: ReturnType<typeof setTimeout> | undefined;
  const prove = () => {
    clearTimeout(probation);
    if (!unproven || !frame) return;
    probation = setTimeout(() => {
      if (!frame) return; // Hidden meanwhile; `start` asks again.
      if (performance.now() - last > PROBATION / 2) giveUp();
      else unproven = false;
    }, PROBATION);
  };

  const start = () => {
    if (frame || reduced || resting || !visible) return;
    last = performance.now();
    windowStart = last;
    windowIntervals = [];
    frame = raf((now) => {
      last = now;
      tick(now);
    });
    prove();
  };

  const stop = () => {
    if (!frame) return;
    caf(frame);
    frame = 0;
    report();
  };

  /** Reduced motion still deserves the picture — one frozen moment of the flow, rendered once. */
  const still = () => {
    const calm = restingPointer();
    const until = performance.now() + STILL_LIMIT;
    for (let i = 1, done = false; !done; i++) {
      done = i === STILL_STEPS || performance.now() > until;
      gl.frame({ time: time + i / 60, dt: 1 / 60, pointer: calm, unseen: !done });
    }
    drawn = true;
    report();
  };

  // A window drag fires resize after resize; a still costs STILL_STEPS simulation steps.
  // Coalesce them: re-render once, shortly after the last change.
  let stillTimer: ReturnType<typeof setTimeout> | undefined;
  const stillSoon = () => {
    clearTimeout(stillTimer);
    stillTimer = setTimeout(still, 150);
  };
  let ended = false;

  let turn = 0;
  const enact = (simulation: Simulation, mine: number) => {
    turn = mine;
    gl.prepare(simulation).then((commit) => {
      if (ended || mine !== turn) return; // A GPU may take longer over one flow than over the next.
      commit();
      if (reduced || resting) stillSoon();
      emit({ type: 'flow', turn, taken: true });
    }, () => {
      if (!ended && mine === turn) emit({ type: 'flow', turn, taken: false });
    });
  };

  const end = () => {
    ended = true;
    stop();
    clearTimeout(stillTimer);
    clearTimeout(probation);
    gl.dispose();
  };

  const giveUp = () => {
    end();
    emit({ type: 'failed', api: gl.api });
  };

  applyTier();
  gl.setColors(init.theme);
  if (reduced) still(); // First, because the page fades the canvas in once it is ready.
  emit({ type: 'ready', api: gl.api, gpuTimer: gl.gpuTimer, capacity: gl.capacity, ...(guest && { guest }) });

  gl.watch((event) => {
    if (ended) return;
    if (event === 'failed') return giveUp();
    unproven = true;
    if (frame) prove();
    else if (drawn) still(); // A rebuilt context starts blank, and no frame is coming to fill it.
  });

  return {
    handle(message: ToField) {
      if (ended) return; // After dispose the renderer is gone; nothing may reach it.
      switch (message.type) {
        case 'init':
          return; // Handled by the entry point.
        case 'resize':
          size = message.size;
          applySize();
          if (reduced || resting) stillSoon();
          return;
        case 'pointer': {
          const now = performance.now();
          const x = message.x;
          const y = 1 - message.y; // DOM y grows downward; GL y grows upward.
          const from = message.inside ? lastPointer : null;
          movePointer(pointer, x, y, from, now - (lastPointer?.at ?? now), size.width / Math.max(1, size.height));
          pointerInside = message.inside;
          lastPointer = message.inside ? { x, y, at: now } : null;
          return;
        }
        case 'theme':
          gl.setColors(message.theme);
          if (reduced || resting) stillSoon();
          return;
        case 'motion':
          reduced = message.reduced;
          // Hold the moment motion stopped at; only a field that never moved needs a still.
          if (reduced) {
            stop();
            if (!drawn) still();
          } else start();
          return;
        case 'flow':
          enact(message.simulation, message.turn);
          return;
        case 'visible':
          visible = message.visible;
          [resting, cost] = [false, 0]; // Whatever kept the processor may be over by now.
          if (visible) start();
          else stop();
          return;
        case 'dispose':
          end();
          return;
        default:
          unreachable(message);
      }
    },
  };
}

export type FieldController = ReturnType<typeof runField>;
