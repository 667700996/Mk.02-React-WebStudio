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
 * Without a GPU the twin is all there is, and it draws the field itself.
 */

import type { FieldRenderer } from '../field/backend.ts';
import { easePointer, movePointer, restingPointer } from '../field/pointer.ts';
import type { FieldTheme } from '../field/protocol.ts';
import { readParticles } from '../field/read.ts';
import { interpret, type Trace } from '../shader/interpret.ts';
import { formatPixels } from './annotate.ts';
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
/** The twin may use this much of a 16.7 ms frame before it follows fewer particles. */
const TWIN_BUDGET = 4;

export type SessionStatus = {
  api: FieldRenderer['api'] | null;
  language: Language;
  particles: number;
  frame: number;
  /** The followed particle's index. */
  picked: number;
};

export type Landing = { distance: number; seconds: number };

export type SessionEvents = {
  onStatus(status: SessionStatus): void;
  onTrace(trace: Trace): void;
  /** `steps`: how long the two have run side by side since they last started from one state. */
  onAgreement(agreement: Agreement, steps: number): void;
  /** Where the GPU put the followed particle, against where it was foreseen; null while it cannot be judged. */
  onLanding(landing: Landing | null): void;
};

export type Session = {
  step(): void;
  setRunning(running: boolean): void;
  setLanguage(language: Language): Promise<void>;
  /** `label`: the font of the marks' text and the colour it stands on. */
  setTheme(theme: FieldTheme, label: { font: string; paper: FieldTheme['ink'] }): void;
  resize(width: number, height: number, dpr: number): void;
  point(x: number, y: number, inside: boolean): void;
  /** Follows the particle nearest to a place in unit space, y up; or one with far to go. */
  pick(at?: { x: number; y: number }): void;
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
  read: typeof readParticles = readParticles,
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
  /** Inputs since the last reading was asked for, to replay on top of it when it arrives late. */
  let journal: StepInput[] = [];
  let foreseen: Foreseen[] = [];
  let pin: Pin | null = null;
  let label = { font: '12px monospace', paper: [1, 1, 1] as FieldTheme['ink'] };
  /** The language asked for last: compiling takes a moment, and another may be wanted by then. */
  let wanted = language;

  const status = () => events.onStatus({ api: gpu?.api ?? null, language: twin.language, particles: active, frame, picked });

  /** Starts the twin again from the GPU's numbers, then replays the frames that passed meanwhile. */
  const adopt = (state: Float32Array, at: number) => {
    twin.state.set(state);
    for (const input of journal) if (input.frame > at) twin.advance(input, 0, active);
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

  /** A rebuilt GPU starts from new particles, and its frame count stood still while it was gone. */
  async function resume() {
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
    forget();
    adopt(answer.state, answer.frame);
  }

  function look() {
    if (!latest) return;
    paths = twin.foresee(latest, inside, picked, AHEAD);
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
    if (plain) drawParticles(plain);
    look();
    draw();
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
      forget();
      plain = plainCanvas().getContext('2d')!;
      sizePlain();
    } else void resume();
    status();
  });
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
      const other = await createTwin(next, PARTICLES);
      if (disposed || wanted !== next) return;
      other.state.set(twin.state);
      twin = other;
      emitTrace();
      status();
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
      gpu?.resize(width * dpr, height * dpr);
      sizePlain();
      forget();
      draw();
    },
    point(x, y, within) {
      const now = performance.now();
      movePointer(pointer, x, y, within ? lastPoint : null, now - (lastPoint?.at ?? now), width / height);
      inside = within;
      lastPoint = within ? { x, y, at: now } : null;
      forget();
    },
    pick(at) {
      if (at) {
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
      emitTrace();
      status();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(handle);
      renderer?.dispose();
    },
  };
}
