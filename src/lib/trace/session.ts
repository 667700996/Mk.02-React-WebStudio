/**
 * # Trace session
 *
 * Runs the GPU field and its CPU twin side by side, one fixed sixtieth of a second at a time. This is the order of things within a step,
 * and what a visitor can do between two of them. What the parts have in common is in `clock.ts`: the frame, and what led to it.
 *
 * The GPU's buffer is read back twice a second and compared with the twin (`readings.ts`). One forecast at a time is pinned to the picture
 * and scored (`forecast.ts`). A lookout may run ahead for a condition of the visitor's (`search.ts`): when its moment comes, the field stops
 * there. The last frames are kept, so that a pixel can be asked how it came by its colour (`pixel.ts`).
 *
 * Without a GPU the twin is all there is, and the drawing shaders run beside it (`standIn.ts`).
 */

import type { FieldRenderer } from '../field/backend.ts';
import { movePointer, restingPointer } from '../field/pointer.ts';
import type { FieldTheme } from '../field/protocol.ts';
import { readField } from '../field/read.ts';
import { interpret, type Trace } from '../shader/interpret.ts';
import { createClock, enter, READ_EVERY, STEP, type Place, type Present } from './clock.ts';
import { createForecast, type Landing } from './forecast.ts';
import type { Law } from './law.ts';
import type { Moment } from './map.ts';
import { createMarks, type Shown } from './marks.ts';
import { MEMORY } from './picture.ts';
import { askPixel, createHistory, type PixelReport } from './pixel.ts';
import { createReadings } from './readings.ts';
import { createSearch, type WatchReport } from './search.ts';
import { createStandIn, openPipeline, redraw } from './standIn.ts';
import { createTwin, uniformsFor, type Agreement, type Language, type StepInput } from './twin.ts';
import type { Lookout } from './watch.ts';

export const PARTICLES = 4096;
/** Traces are for reading: ten a second are more than anyone can. */
const TRACE_EVERY = 6;
/** Ink per particle and frame: heavier than the home page's, whose particles are many more. */
const OPACITY = 0.16;
/** What may be spent, in ms, on a past for a field that opens standing still. */
const WARM_LIMIT = 800;
/** The twin may use this much of a 16.7 ms frame before it follows fewer particles. */
const TWIN_BUDGET = 4;
/** An age that a particle does not die of within a step: even the shortest life has 300 of them. */
const YOUNG = 0.99;

export type SessionStatus = {
  api: FieldRenderer['api'] | null;
  language: Language;
  particles: number;
  frame: number;
  /** The followed particle's index. */
  picked: number;
  /** The share of the particles that leave the picture in a single step of the flow in force. */
  leaving: number;
};

export type SessionEvents = {
  onStatus(status: SessionStatus): void;
  onTrace(trace: Trace): void;
  /** `steps`: how long the two have run side by side since they last started from one state. */
  onAgreement(agreement: Agreement | null, steps: number): void;
  /** Where the GPU put the followed particle, against where it was foreseen; null while it cannot be judged. */
  onLanding(landing: Landing | null): void;
  /** After every step and every change of particle: what the followed one was given. */
  onMoment?(moment: Moment): void;
  /** The particles as they were read back from the GPU, or the twin's where there is none. */
  onReading?(state: Float32Array, particles: number): void;
  onWatch?(report: WatchReport): void;
  /** The picture of a field that stands still was laid down again, in the ink of another theme. */
  onRepaint?(): void;
};

export type Session = {
  step(): void;
  /** Lets a while pass at once, so that a field that will stand still has a picture, and has been compared. */
  warm(): void;
  /** Where the followed particle is. */
  place(): Place;
  setRunning(running: boolean): void;
  setLanguage(language: Language): Promise<void>;
  /**
   * Puts another flow in force, on the GPU and here, between two frames. Rejects if this GPU will not have it. False if yet another was
   * asked for meanwhile, and this one never came into force.
   */
  enact(law: Law): Promise<boolean>;
  /**
   * Looks out for a condition, made for the language and the flow in force; another flow or language ends it. The field stops by itself
   * when the condition comes true. Null ends it as well.
   */
  watch(lookout: Lookout | null): void;
  setMarks(marks: Shown): void;
  /** `label`: the font of the marks' text and the colour it stands on. */
  setTheme(theme: FieldTheme, label: { font: string; paper: FieldTheme['ink'] }): void;
  resize(width: number, height: number, dpr: number): void;
  point(x: number, y: number, inside: boolean): void;
  /** Follows the particle nearest to a place, or one by its index; or one with far to go. */
  pick(at?: Place | number): void;
  /** How the pixel at a place came by its colour, or the nearest one that has any. `null` ends the questioning. */
  inspect(at: Place | 'followed' | 'any' | null): PixelReport | null;
  dispose(): void;
};

/** Counts those that were reborn though they were not old: what leaves the picture begins anew somewhere else. */
function shareLeaving(before: Float32Array, after: Float32Array, particles: number) {
  let left = 0;
  for (let at = 2; at < particles * 4; at += 4) if (!after[at] && before[at] < YOUNG) left += 1;
  return left / particles;
}

export async function createSession(
  renderer: FieldRenderer | null,
  /** A canvas under the overlay that no GPU API has claimed, for drawing without one. */
  plainCanvas: () => HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  language: Language,
  events: SessionEvents,
  read: typeof readField = readField,
): Promise<Session> {
  const now: Present = {
    gpu: renderer, twin: await createTwin(language, PARTICLES),
    time: Math.random() * 1000, frame: 0, latest: null, before: new Float32Array(PARTICLES * 4),
    active: PARTICLES, picked: 0, pointer: restingPointer(), inside: false, width: 1, height: 1, running: false, disposed: false,
  };
  let lastPoint: { x: number; y: number; at: number } | null = null;
  let standIn: ReturnType<typeof createStandIn> | null = null;
  let theme: FieldTheme = { ink: [0, 0, 0], accent: [1, 0.31, 0] };
  let dpr = 1;
  let twinMs = 0;
  /** The mean of some counts, and how many they were. */
  let [leaving, counts] = [0, 0];
  /** The pixel asked about. */
  let asked: Place | null = null;
  let repaints = 0;
  let shown: Shown = 'path';
  /** The language asked for last: compiling takes a moment, and another may be wanted by then. */
  let wanted = language;
  /** The flow in force, unless it is the site's own, and how many have been asked for. */
  let law: Law | null = null;
  let laws = 0;

  const readGpu = async () => now.gpu && read(now.gpu);
  const history = createHistory();
  const marks = createMarks(overlay, now);
  const forecast = createForecast(now, events.onLanding);
  const search = createSearch(now, readGpu, {
    onReport: (report) => events.onWatch?.(report),
    onNews: draw,
    onFound(index) {
      now.picked = index;
      forecast.forget();
      forecast.look();
      tell();
    },
  });
  const readings = createReadings(now, readGpu, {
    onReading: events.onReading,
    onAgreement: events.onAgreement,
    judge: forecast.judge,
    bound: () => !!search.current()?.next,
    onResumed(rebuilt) {
      if (rebuilt) history.clear();
      upset();
    },
    onAdopted() {
      history.frames.at(-1)?.state.set(now.twin.state);
      search.startAgain();
    },
  });
  const clock = createClock(now, step);

  function status() {
    const { gpu, twin, active, frame, picked } = now;
    events.onStatus({ api: gpu?.api ?? null, language: twin.language, particles: active, frame, picked, leaving });
  }

  function emitTrace() {
    if (!now.latest) return;
    const shader = search.current()?.watch.shader ?? now.twin.shader;
    events.onTrace(interpret(shader, { uniforms: uniformsFor(now.twin.language, now.latest), state: now.before, index: now.picked }).trace);
  }

  function emitMoment() {
    const { latest, before, picked } = now;
    if (latest) events.onMoment?.({ input: latest, particle: before.subarray(picked * 4, picked * 4 + 4), index: picked, state: before });
  }

  function tell() {
    emitMoment();
    emitTrace();
    status();
  }

  function draw() {
    marks.draw({ ...forecast.seen(), shown, asked, lookout: search.current() });
  }

  /** The pointer moved, or the size did: nothing foreseen applies any more. */
  function upset() {
    forecast.forget();
    search.upset();
  }

  function remember(input: StepInput) {
    const [width, height] = now.gpu?.resolution ?? [overlay.width, overlay.height];
    const ink = { colors: theme, opacity: OPACITY };
    history.keep(now.twin.state, { ...ink, frame: input.frame, dt: input.dt, width, height, input, law, ...(standIn && { count: now.active }) });
    standIn?.paint(now.twin.state, now.active, { ...ink, dt: STEP });
  }

  /** The frame that has begun is played, on both sides. */
  function play(input: StepInput) {
    now.gpu?.frame(input);
    const start = performance.now();
    now.twin.advance(input, 0, now.active);
    twinMs += (performance.now() - start - twinMs) * 0.05;
    if (!now.running || now.frame % READ_EVERY === 0) leaving += (shareLeaving(now.before, now.twin.state, now.active) - leaving) / ++counts;
    if (twinMs > TWIN_BUDGET && now.active > 256) {
      now.active /= 2;
      search.mistrust();
      twinMs = 0;
      if (now.picked >= now.active) {
        now.picked %= now.active;
        forecast.forget();
      }
    }
    readings.note(input);
    remember(input);
  }

  function step() {
    const goesOn = search.leave();
    const input = enter(now);
    const opinion = search.foresee(input);
    play(input);
    forecast.look();
    const met = search.met();
    if (met) {
      now.picked = met.index;
      clock.stop();
      search.report({ at: met, reborn: !now.twin.state[met.index * 4 + 2], gpu: opinion ?? Promise.resolve(null) });
    }
    draw();
    emitMoment();
    if (!now.running || goesOn || now.frame % TRACE_EVERY === 0) {
      emitTrace();
      status();
      if (!met) search.report();
    }
    if (!now.running && !met) search.goOn();
    if (now.frame % READ_EVERY === 0) void readings.compare();
  }

  /**
   * Ink that lies on the picture stays as it was. While the field runs it fades within seconds. If it stands still, the kept frames are
   * drawn once more, without the GPU, which is given the result.
   */
  async function repaint() {
    const mine = ++repaints;
    const pipeline = standIn?.pipeline ?? (await openPipeline(PARTICLES));
    if (now.disposed || now.running || mine !== repaints || !history.frames.length) return;
    redraw(pipeline, history.frames, now.active, theme);
    if (standIn) standIn.show();
    else now.gpu?.setPicture?.(pipeline.picture);
    events.onRepaint?.();
  }

  async function takeOver() {
    const pipeline = await openPipeline(PARTICLES);
    if (now.disposed) return;
    history.clear(); // It begins with a blank canvas.
    standIn = createStandIn(plainCanvas(), pipeline);
    standIn.resize(now.width * dpr, now.height * dpr);
    if (!now.latest) return;
    // Paused or not, there is a picture at once.
    remember(now.latest);
    forecast.look();
    draw();
  }

  now.gpu?.watch((event) => {
    if (event === 'failed') {
      now.gpu = null; // The twin carries on alone.
      history.clear();
      forecast.forget();
      events.onAgreement(null, 0);
      takeOver().catch(() => {}); // Then the numbers go on without a picture.
    } else void readings.resume(true);
    status();
  });
  overlay.addEventListener('contextrestored', draw);
  if (!now.gpu) await takeOver().catch(() => {});
  now.gpu?.setOpacity(OPACITY);
  const first = await readGpu();
  if (first) {
    now.frame = first.frame;
    readings.adopt(first.state, first.frame);
  } else for (let i = 0; i < now.twin.state.length; i++) now.twin.state[i] = Math.random();
  now.picked = Math.floor(Math.random() * now.active);

  return {
    step,
    warm() {
      const until = performance.now() + WARM_LIMIT;
      for (let i = 1; i < MEMORY && performance.now() < until; i++) play(enter(now));
      step();
      void readings.compare();
    },
    place: () => ({ x: now.twin.state[now.picked * 4], y: now.twin.state[now.picked * 4 + 1] }),
    setRunning(next) {
      if (next === now.running || now.disposed) return;
      if (next) return clock.start();
      clock.stop();
      search.goOn();
    },
    async setLanguage(next) {
      wanted = next;
      if (next === now.twin.language) return;
      const mine = laws;
      const other = await createTwin(next, PARTICLES, law?.shader[next]);
      if (now.disposed || wanted !== next || mine !== laws) return;
      other.state.set(now.twin.state);
      now.twin = other;
      search.watch(null);
      emitTrace();
      status();
    },
    async enact(next) {
      const mine = ++laws;
      const [commit, twins] = await Promise.all([
        now.gpu?.prepare(next.source),
        Promise.all((['wgsl', 'glsl'] as const).map((spoken) => createTwin(spoken, PARTICLES, next.shader[spoken]))),
      ]);
      if (now.disposed || mine !== laws) return false;
      commit?.();
      const other = twins.find((each) => each.language === wanted)!;
      other.state.set(now.twin.state);
      now.twin = other;
      law = next;
      search.watch(null);
      // Another flow, another cost: what the last one could not keep up with is tried again.
      [now.active, twinMs, leaving, counts] = [PARTICLES, 0, 0, 0];
      forecast.renew();
      forecast.forget();
      void readings.resume(false); // A reading on its way was of the old flow.
      emitTrace();
      status();
      return true;
    },
    watch(next) {
      search.watch(next);
      if (now.running) return;
      search.goOn();
      draw();
      emitTrace();
    },
    setMarks(next) {
      shown = next;
      draw();
    },
    setTheme(next, label) {
      theme = next;
      marks.dress(next, label);
      now.gpu?.setColors(next);
      draw();
      if (!now.running && history.frames.length) void repaint().catch(() => {}); // Then it changes with the next frames.
    },
    resize(width, height, nextDpr) {
      [now.width, now.height, dpr] = [Math.max(1, width), Math.max(1, height), nextDpr];
      marks.resize(dpr);
      const [wide, high] = now.gpu?.resolution ?? [0, 0];
      now.gpu?.resize(now.width * dpr, now.height * dpr);
      if (!now.gpu || now.gpu.resolution[0] !== wide || now.gpu.resolution[1] !== high) {
        history.clear(); // The canvas starts again from blank.
        asked = null;
      }
      standIn?.resize(now.width * dpr, now.height * dpr);
      upset();
      draw();
    },
    point(x, y, within) {
      const at = performance.now();
      // Once it has left, its force fades where it last was.
      if (within) movePointer(now.pointer, x, y, lastPoint, at - (lastPoint?.at ?? at), now.width / now.height);
      now.inside = within;
      lastPoint = within ? { x, y, at } : null;
      upset();
    },
    pick(at) {
      if (typeof at === 'number') now.picked = Math.min(at, now.active - 1);
      else if (at) {
        let nearest = Infinity;
        for (let i = 0; i < now.active; i++) {
          const distance = Math.hypot((now.twin.state[i * 4] - at.x) * now.width, (now.twin.state[i * 4 + 1] - at.y) * now.height);
          if (distance < nearest) [nearest, now.picked] = [distance, i];
        }
      } else now.picked = forecast.farthest();
      forecast.forget();
      forecast.look();
      draw();
      tell();
    },
    inspect(at) {
      if (at && !history.frames.length) step(); // Just resized: a blank canvas has nothing to tell.
      const report = at && history.frames.length ? askPixel(history.frames, at, now, {
        api: now.gpu?.api ?? 'wasm',
        law,
        picture: async (window, frame) => {
          if (!now.gpu) return standIn && standIn.cut(window);
          const answer = await read(now.gpu, window);
          return answer?.frame === frame ? answer.pixels : null;
        },
      }) : null;
      asked = report && report.place;
      draw();
      return report;
    },
    dispose() {
      now.disposed = true;
      clock.stop();
      search.dispose();
      overlay.removeEventListener('contextrestored', draw);
      renderer?.dispose();
    },
  };
}
