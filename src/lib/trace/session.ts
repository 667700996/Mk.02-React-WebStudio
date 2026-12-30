/**
 * # Trace session
 *
 * Runs the GPU field and its CPU twin side by side, one fixed sixtieth of a second at a time, and
 * keeps score. The GPU's buffer is read back twice a second and laid over a copy of the twin's
 * from the same frame. Every ten seconds the twin starts again from the GPU's own numbers, so
 * each score is of a run whose beginning is known.
 *
 * One forecast at a time is pinned to the picture: a mark where the followed particle should be two
 * seconds from now, which the GPU then hits or misses. A forecast assumes that the pointer stays
 * where it is, so when it moves, what was foreseen is dropped and not scored.
 *
 * The last frames are kept, so that a pixel can be asked how it came by its colour: its history is
 * played again by the drawing shaders (see `picture.ts`), and the same pixels are read from the GPU.
 *
 * Without a GPU the twin is all there is, and it draws the field itself.
 */

import type { FieldRenderer } from '../field/backend.ts';
import { easePointer, movePointer, restingPointer } from '../field/pointer.ts';
import type { FieldTheme } from '../field/protocol.ts';
import { readField, type PixelWindow } from '../field/read.ts';
import { interpret, type Trace } from '../shader/interpret.ts';
import { formatPixels } from './annotate.ts';
import type { Law } from './law.ts';
import type { Moment } from './map.ts';
import { explain, GRID, MEMORY, replay, type DrawingStage, type DrawnFrame, type PixelEvent, type Replay } from './picture.ts';
import { compareStates, createTwin, uniformsFor, type Agreement, type Language, type Path, type StepInput, type Twin } from './twin.ts';

export const PARTICLES = 4096;
/** Steps the twin looks ahead: eleven seconds, which outlasts any particle. */
const AHEAD = 660;
const STEP = 1 / 60;
const READ_EVERY = 30;
const EPOCH = 600;
/** Traces are for reading: ten a second are more than anyone can. */
const TRACE_EVERY = 6;
/** A prediction is judged when it is this many steps old: two seconds. */
const JUDGE_AFTER = 120;
/** How long a verdict stays on screen, in steps. */
const VERDICT_FOR = 90;
/** Ink per particle and frame: heavier than the home page's, whose particles are many more. */
const OPACITY = 0.16;
/** Pixels to a side of the window around the one that is asked about: odd, so that it has a middle. */
const ASKED = 11;
/** The twin may use this much of a 16.7 ms frame before it follows fewer particles. */
const TWIN_BUDGET = 4;
/** The same for the paths ahead, ms: beyond it they are followed less far. */
const LOOK_BUDGET = 6;

export type SessionStatus = {
  api: FieldRenderer['api'] | null;
  language: Language;
  particles: number;
  frame: number;
  /** The followed particle's index. */
  picked: number;
};

export type Landing = { distance: number; seconds: number };

/** A step of a pixel's making: the four shaders, in the order they run. */
export type PixelStage = 'update' | DrawingStage;

export type PixelReport = Replay & {
  frame: number;
  x: number;
  y: number;
  /** Where that is, in unit space, y up. */
  place: { x: number; y: number };
  /** The same window as the GPU has it, or null when it cannot be read. */
  gpu: Promise<Uint8Array | null>;
  /** One shader's part in one event, or null when that frame is no longer known. */
  trace(event: PixelEvent, stage: PixelStage): Trace | null;
};

export type SessionEvents = {
  onStatus(status: SessionStatus): void;
  onTrace(trace: Trace): void;
  /** `steps`: how long the two have run side by side since they last started from one state. */
  onAgreement(agreement: Agreement, steps: number): void;
  /** Where the GPU put the followed particle, against where it was foreseen; null while it cannot be judged. */
  onLanding(landing: Landing | null): void;
  /** After every step and every change of particle: what the followed one was given. */
  onMoment?(moment: Moment): void;
};

export type Session = {
  step(): void;
  setRunning(running: boolean): void;
  setLanguage(language: Language): Promise<void>;
  /**
   * Puts another flow in force, on the GPU and here, between two frames. Rejects if this GPU will not
   * have it. False if yet another was asked for meanwhile, and this one never came into force.
   */
  enact(law: Law): Promise<boolean>;
  /** `label`: the font of the marks' text and the colour it stands on. */
  setTheme(theme: FieldTheme, label: { font: string; paper: FieldTheme['ink'] }): void;
  resize(width: number, height: number, dpr: number): void;
  point(x: number, y: number, inside: boolean): void;
  /** Follows the particle nearest to a place in unit space, y up; or one by its index; or one with far to go. */
  pick(at?: { x: number; y: number } | number): void;
  /**
   * How the pixel at a place in unit space, y up, came by its colour, or the nearest one that has
   * any; `followed` and `any` are where a particle is now. `null` ends the questioning.
   */
  inspect(at: { x: number; y: number } | 'followed' | 'any' | null): PixelReport | null;
  dispose(): void;
};

type Foreseen = { frame: number; index: number; x: number; y: number };
/** The forecast on show, and by how much it missed once that is known. */
type Pin = Foreseen & { missed: number | null };

export async function createSession(
  renderer: FieldRenderer | null,
  /** A canvas under the overlay that no GPU API has claimed, for drawing without one. */
  plainCanvas: () => HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  language: Language,
  events: SessionEvents,
  read: typeof readField = readField,
): Promise<Session> {
  let twin: Twin = await createTwin(language, PARTICLES);
  const context = overlay.getContext('2d')!;
  const pointer = restingPointer();
  let inside = false;
  let lastPoint: { x: number; y: number; at: number } | null = null;

  let gpu = renderer;
  let plain = gpu ? null : plainCanvas().getContext('2d')!;
  let width = 1;
  let height = 1;
  let dpr = 1;
  let theme: FieldTheme = { ink: [0, 0, 0], accent: [1, 0.31, 0] };
  let time = Math.random() * 1000;
  let frame = 0;
  let epoch = 0;
  let active = PARTICLES;
  let twinMs = 0;
  /** How many frames ahead a path is worked out, and what that costs. */
  let ahead = AHEAD;
  let lookMs = 0;
  let picked = 0;
  let paths: Path[] = [];
  let handle = 0;
  let running = false;
  let disposed = false;
  let reading = false;
  /** The state before the latest step: what the latest trace started from. */
  const before = new Float32Array(PARTICLES * 4);
  let latest: StepInput | null = null;
  /** Goes up when the GPU's particles are replaced: a reading asked for before then means nothing. */
  let generation = 0;
  /** The latest frames, oldest first, and the input that led to each. */
  let drawn: Array<DrawnFrame & { input: StepInput; law: Law | null }> = [];
  /** Inputs since the last reading was asked for, to replay on top of it when it arrives late. */
  let journal: StepInput[] = [];
  let foreseen: Foreseen[] = [];
  let pin: Pin | null = null;
  /** The pixel asked about, in unit space, y up. */
  let marked: { x: number; y: number } | null = null;
  let label = { font: '12px monospace', paper: [1, 1, 1] as FieldTheme['ink'] };
  /** The language asked for last: compiling takes a moment, and another may be wanted by then. */
  let wanted = language;
  /** The flow in force, unless it is the site's own, and how many have been asked for. */
  let law: Law | null = null;
  let laws = 0;

  const status = () => events.onStatus({ api: gpu?.api ?? null, language: twin.language, particles: active, frame, picked });

  /** Starts the twin again from the GPU's numbers, then replays the frames that passed meanwhile. */
  const adopt = (state: Float32Array, at: number) => {
    twin.state.set(state);
    for (const input of journal) if (input.frame > at) twin.advance(input, 0, active);
    drawn.at(-1)?.state.set(twin.state);
    epoch = at;
  };

  async function compare() {
    if (!gpu || reading) return;
    reading = true;
    journal = [];
    const at = frame;
    const mine = twin.state.slice();
    const started = epoch;
    const asked = generation;
    const answer = await read(gpu);
    if (asked !== generation || disposed) return;
    reading = false;
    if (!answer) return;
    if (at > started) events.onAgreement(compareStates(answer.state, mine, active, width, height), at - started);

    const promise = foreseen.find((entry) => entry.frame === at && entry.index === picked);
    if (promise) {
      const x = (answer.state[picked * 4] - promise.x) * width;
      const y = (answer.state[picked * 4 + 1] - promise.y) * height;
      const distance = Math.hypot(x, y);
      events.onLanding({ distance, seconds: JUDGE_AFTER * STEP });
      if (pin?.frame === at) pin.missed = distance;
    }
    foreseen = foreseen.filter((entry) => entry.frame > at);
    if (at - started >= EPOCH) adopt(answer.state, at);
  }

  /**
   * Starts again from what the GPU holds now. A rebuilt one has new particles and a blank canvas, and its
   * frame count stood still while it was gone.
   */
  async function resume(rebuilt: boolean) {
    const asked = ++generation;
    reading = true;
    journal = [];
    const at = frame;
    const answer = gpu && (await read(gpu));
    if (asked !== generation || disposed) return;
    reading = false;
    if (!answer) return;
    const behind = at - answer.frame;
    frame -= behind;
    for (const input of journal) input.frame -= behind;
    if (rebuilt) drawn = [];
    forget();
    adopt(answer.state, answer.frame);
  }

  /** Keeps the frame just drawn, in the memory of one that no pixel remembers any more. */
  function remember(input: StepInput) {
    const [w, h] = gpu?.resolution ?? [overlay.width, overlay.height];
    if (drawn.length && (drawn[0].width !== w || drawn[0].height !== h)) drawn = []; // Resizing cleared the canvas.
    const state = drawn.length < MEMORY ? new Float32Array(PARTICLES * 4) : drawn.shift()!.state;
    state.set(twin.state);
    drawn.push({ frame: input.frame, state, dt: input.dt, width: w, height: h, colors: theme, opacity: OPACITY, input, law });
  }

  function look() {
    if (!latest) return;
    const start = performance.now();
    paths = twin.foresee(latest, inside, picked, ahead);
    lookMs += (performance.now() - start - lookMs) * 0.05;
    if (lookMs > LOOK_BUDGET && ahead > JUDGE_AFTER * 2) [ahead, lookMs] = [Math.max(JUDGE_AFTER * 2, Math.round(ahead / 2)), 0];
    const path = paths[picked % 4];
    const due = frame + JUDGE_AFTER;
    if (gpu && due % READ_EVERY === 0 && path.length > JUDGE_AFTER) {
      const entry = { frame: due, index: picked, x: path.points[JUDGE_AFTER * 2], y: path.points[JUDGE_AFTER * 2 + 1] };
      foreseen.push(entry);
      pin ??= { ...entry, missed: null };
    }
    if (pin && frame > pin.frame + VERDICT_FOR) pin = null;
  }

  function emitTrace() {
    if (!latest) return;
    events.onTrace(interpret(twin.shader, { uniforms: uniformsFor(twin.language, latest), state: before, index: picked }).trace);
  }

  const emitMoment = () => latest && events.onMoment?.({ input: latest, particle: before.subarray(picked * 4, picked * 4 + 4), index: picked });

  const css = ([r, g, b]: FieldTheme['ink'], alpha: number) => `rgb(${r * 255} ${g * 255} ${b * 255} / ${alpha})`;

  /** The field by hand, for want of a GPU: dim the last frame, then a pixel for each particle. */
  function drawParticles(onto: CanvasRenderingContext2D) {
    onto.globalCompositeOperation = 'destination-out';
    onto.fillStyle = 'rgb(0 0 0 / 0.06)';
    onto.fillRect(0, 0, onto.canvas.width, onto.canvas.height);
    onto.globalCompositeOperation = 'source-over';
    onto.fillStyle = css(theme.ink, 0.3);
    for (let i = 0; i < active; i++) {
      onto.fillRect(twin.state[i * 4] * onto.canvas.width, (1 - twin.state[i * 4 + 1]) * onto.canvas.height, dpr, dpr);
    }
  }

  function draw() {
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    const place = (points: ArrayLike<number>, at: number) => [points[at] * width, (1 - points[at + 1]) * height] as const;

    context.lineCap = 'round';
    context.lineJoin = 'round';
    if (marked) {
      const [x, y] = place([marked.x, marked.y], 0);
      context.strokeStyle = css(theme.accent, 1);
      context.lineWidth = 2;
      context.strokeRect(x - 9, y - 9, 18, 18);
      return;
    }
    for (const { index, points, length } of paths) {
      const chosen = index === picked;
      context.beginPath();
      for (let step = 0; step < length; step++) context.lineTo(...place(points, step * 2));
      // The three neighbours came for free, one lane each; they stay in the background.
      context.strokeStyle = chosen ? css(theme.accent, 1) : css(theme.ink, 0.28);
      context.lineWidth = chosen ? 2 : 1;
      context.stroke();
      context.fillStyle = context.strokeStyle;
      // A mark for every second ahead, down to the last.
      for (let step = 60; step < length && chosen; step += 60) {
        context.beginPath();
        context.arc(...place(points, step * 2), 2.5, 0, 7);
        context.fill();
      }
      const [x, y] = place(points, 0);
      context.beginPath();
      context.arc(x, y, chosen ? 5 : 2, 0, 7);
      context.fill();
      if (!chosen) continue;
      context.beginPath();
      context.arc(x, y, 12, 0, 7);
      context.lineWidth = 1;
      context.stroke();
    }
    if (pin) drawPin(pin);
  }

  /** The pinned forecast: an open ring where the particle should come, filled in once it has. */
  function drawPin({ frame: due, x, y, missed }: Pin) {
    const at = [x * width, (1 - y) * height] as const;
    context.strokeStyle = css(theme.ink, 1);
    context.lineWidth = 1.5;
    context.setLineDash(missed === null ? [3, 3] : []);
    context.beginPath();
    context.arc(...at, 9, 0, 7);
    context.stroke();
    context.setLineDash([]);

    const text = missed === null ? `here in ${Math.max(0, due - frame)} frames` : `missed by ${formatPixels(missed)}`;
    const right = at[0] < width * 0.6;
    context.font = label.font;
    context.textAlign = right ? 'left' : 'right';
    context.textBaseline = 'middle';
    const from = [at[0] + (right ? 26 : -26), Math.min(height - 12, Math.max(12, at[1]))] as const;
    // The outline in the page's own colour keeps the words legible over any number of particles.
    context.strokeStyle = css(label.paper, 0.9);
    context.lineWidth = 5;
    context.strokeText(text, ...from);
    context.fillStyle = css(missed === null ? theme.ink : theme.accent, 1);
    context.fillText(text, ...from);
  }

  function step() {
    easePointer(pointer, inside, STEP);
    time += STEP;
    frame += 1;
    const input: StepInput = { time, dt: STEP, aspect: gpu ? gpu.resolution[0] / gpu.resolution[1] : width / height, frame, count: PARTICLES, pointer: { ...pointer } };
    latest = input;
    before.set(twin.state);
    gpu?.frame(input);
    const start = performance.now();
    twin.advance(input, 0, active);
    twinMs += (performance.now() - start - twinMs) * 0.05;
    if (twinMs > TWIN_BUDGET && active > 256) {
      active /= 2;
      twinMs = 0;
      if (picked >= active) {
        picked %= active;
        forget();
      }
    }
    if (reading) journal.push(input);
    remember(input);
    if (plain) drawParticles(plain);
    look();
    draw();
    emitMoment();
    if (!running || frame % TRACE_EVERY === 0) {
      emitTrace();
      status();
    }
    if (frame % READ_EVERY === 0) void compare();
  }

  function sizePlain() {
    if (plain) [plain.canvas.width, plain.canvas.height] = [Math.round(width * dpr), Math.round(height * dpr)];
  }

  let last = 0;
  const tick = (now: number) => {
    handle = requestAnimationFrame(tick);
    // A fixed step on any display: 120 Hz panels skip every other callback, slow ones run slow.
    if (now - last < 1000 * STEP - 2) return;
    last = now;
    step();
  };

  /** The pointer moved, or another particle is followed: what was foreseen no longer applies. */
  const forget = () => {
    if (foreseen.length) events.onLanding(null);
    foreseen = [];
    pin = null;
  };

  gpu?.watch((event) => {
    if (event === 'failed') {
      gpu = null; // The twin carries on alone.
      drawn = [];
      forget();
      plain = plainCanvas().getContext('2d')!;
      sizePlain();
    } else void resume(true);
    status();
  });
  gpu?.setOpacity(OPACITY);
  const first = gpu && (await read(gpu));
  if (first) {
    frame = first.frame;
    adopt(first.state, first.frame);
  } else for (let i = 0; i < twin.state.length; i++) twin.state[i] = Math.random();
  picked = Math.floor(Math.random() * active);

  return {
    step,
    setRunning(next) {
      if (next === running || disposed) return;
      running = next;
      if (running) handle = requestAnimationFrame(tick);
      else cancelAnimationFrame(handle);
    },
    async setLanguage(next) {
      wanted = next;
      if (next === twin.language) return;
      const mine = laws;
      const other = await createTwin(next, PARTICLES, law?.shader[next]);
      if (disposed || wanted !== next || mine !== laws) return;
      other.state.set(twin.state);
      twin = other;
      emitTrace();
      status();
    },
    async enact(next) {
      const mine = ++laws;
      const [commit, twins] = await Promise.all([
        gpu?.prepare(next.source),
        Promise.all((['wgsl', 'glsl'] as const).map((spoken) => createTwin(spoken, PARTICLES, next.shader[spoken]))),
      ]);
      if (disposed || mine !== laws) return false;
      commit?.();
      const other = twins.find((each) => each.language === wanted)!;
      other.state.set(twin.state);
      twin = other;
      law = next;
      // Another flow, another cost: what the last one could not keep up with is tried again.
      [active, twinMs, ahead, lookMs] = [PARTICLES, 0, AHEAD, 0];
      forget();
      void resume(false); // A reading on its way was of the old flow.
      emitTrace();
      status();
      return true;
    },
    setTheme(next, nextLabel) {
      theme = next;
      label = nextLabel;
      gpu?.setColors(next);
      draw();
    },
    resize(nextWidth, nextHeight, nextDpr) {
      width = Math.max(1, nextWidth);
      height = Math.max(1, nextHeight);
      dpr = nextDpr;
      overlay.width = Math.round(width * dpr);
      overlay.height = Math.round(height * dpr);
      const [wide, high] = gpu?.resolution ?? [0, 0];
      gpu?.resize(width * dpr, height * dpr);
      if (!gpu || gpu.resolution[0] !== wide || gpu.resolution[1] !== high) {
        drawn = []; // The canvas starts again from blank.
        marked = null;
      }
      sizePlain();
      forget();
      draw();
    },
    point(x, y, within) {
      const now = performance.now();
      // Once it has left, its force fades where it last was.
      if (within) movePointer(pointer, x, y, lastPoint, now - (lastPoint?.at ?? now), width / height);
      inside = within;
      lastPoint = within ? { x, y, at: now } : null;
      forget();
    },
    pick(at) {
      if (typeof at === 'number') picked = Math.min(at, active - 1);
      else if (at) {
        let nearest = Infinity;
        for (let i = 0; i < active; i++) {
          const distance = Math.hypot((twin.state[i * 4] - at.x) * width, (twin.state[i * 4 + 1] - at.y) * height);
          if (distance < nearest) [nearest, picked] = [distance, i];
        }
      } else if (latest) {
        // Of a few groups taken at random, the particle with the longest way to go makes the best story.
        let longest = 0;
        for (let i = 0; i < 12; i++) {
          for (const { index, points, length } of twin.foresee(latest, inside, Math.floor(Math.random() * active), AHEAD)) {
            let way = 0;
            for (let step = 1; step < length; step++) {
              way += Math.hypot((points[step * 2] - points[step * 2 - 2]) * width, (points[step * 2 + 1] - points[step * 2 - 1]) * height);
            }
            if (way > longest) [longest, picked] = [way, index];
          }
        }
      }
      forget();
      look();
      draw();
      emitMoment();
      emitTrace();
      status();
    },
    inspect(at) {
      if (at && !drawn.length) step(); // Just resized: a blank canvas has nothing to tell.
      const now = drawn.at(-1);
      marked = null;
      if (!at || !now) {
        draw();
        return null;
      }
      // Of many particles one is surely past its first moments, when it has laid down next to nothing.
      const index = at === 'any' ? Array.from({ length: 50 }, () => Math.floor(Math.random() * active)).find((i) => now.state[i * 4 + 2] > 0.2 && now.state[i * 4 + 2] < 0.8) ?? picked : picked;
      const place = typeof at === 'string' ? { x: now.state[index * 4], y: now.state[index * 4 + 1] } : at;
      const within = (value: number, size: number) => Math.max(0, Math.min(size - 1, Math.floor(value * size)));
      let asked = { x: within(place.x, now.width), y: within(1 - place.y, now.height) };
      const window: PixelWindow = {
        x: Math.max(0, Math.min(now.width - ASKED, asked.x - (ASKED - 1) / 2)),
        y: Math.max(0, Math.min(now.height - ASKED, asked.y - (ASKED - 1) / 2)),
        width: Math.min(ASKED, now.width),
        height: Math.min(ASKED, now.height),
      };
      const { language: spoken, shader } = twin;
      const frames = [...drawn];
      const play = () => replay(frames, window, asked, spoken, { api: gpu?.api ?? 'webgpu', steps: GRID });
      let answer = play();
      if (!answer.events.length) {
        // Most of the picture is blank paper, and nobody aims at a pixel exactly: take the nearest with ink.
        const inked = Array.from({ length: answer.pixels.length / 4 }, (_, i) => ({ x: window.x + (i % window.width), y: window.y + Math.floor(i / window.width), ink: answer.pixels[i * 4 + 3] }))
          .filter(({ ink }) => ink)
          .sort((a, b) => Math.hypot(a.x - asked.x, a.y - asked.y) - Math.hypot(b.x - asked.x, b.y - asked.y));
        if (inked.length) {
          asked = { x: inked[0].x, y: inked[0].y };
          answer = play();
        }
      }
      const found = { x: (asked.x + 0.5) / now.width, y: 1 - (asked.y + 0.5) / now.height };
      marked = found;
      draw();
      return {
        ...answer,
        ...asked,
        place: found,
        frame: now.frame,
        gpu: gpu ? read(gpu, window).then((answer) => (answer?.frame === now.frame ? answer.pixels : null)) : Promise.resolve(null),
        trace(event, stage) {
          const at = frames.findIndex((frame) => frame.frame === event.frame);
          if (at < 0) return null;
          if (event.particle === null || stage !== 'update') return explain(event, frames[at], asked, stage === 'update' ? 'fade' : stage, spoken);
          if (!at || frames[at].law !== law) return null; // Moved by a flow that is no longer in force.
          return interpret(shader, { uniforms: uniformsFor(spoken, frames[at].input), state: frames[at - 1].state, index: event.particle }).trace;
        },
      };
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(handle);
      renderer?.dispose();
    },
  };
}
