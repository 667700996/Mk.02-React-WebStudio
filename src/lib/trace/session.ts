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
 * A lookout may run ahead of the twin for a condition of the visitor's (see `watch.ts`). When its moment
 * comes, the field stops there.
 *
 * Without a GPU the twin is all there is, and the drawing shaders run beside it (see `software.ts`).
 */

import type { FieldRenderer } from '../field/backend.ts';
import { easePointer, movePointer, restingPointer } from '../field/pointer.ts';
import type { Pipeline } from '../field/software.ts';
import type { FieldTheme } from '../field/protocol.ts';
import { readField, type PixelWindow } from '../field/read.ts';
import { interpret, type Trace } from '../shader/interpret.ts';
import { formatPixels } from './annotate.ts';
import type { Law } from './law.ts';
import type { Moment } from './map.ts';
import { explain, GRID, MEMORY, replay, type DrawingStage, type DrawnFrame, type PixelEvent, type Replay } from './picture.ts';
import { holdsFor, HORIZON, type Lookout, type Sighting } from './watch.ts';
import { compareStates, compileField, createTwin, uniformsFor, type Agreement, type Language, type Path, type StepInput, type Twin } from './twin.ts';

export const PARTICLES = 4096;
/** Steps the twin looks ahead: eleven seconds, which outlasts any particle. */
const AHEAD = 660;
export const STEP = 1 / 60;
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
/** What looking ahead for a condition may use of a frame, ms, and what it may use while the field stands still. */
const SEARCH_BUDGET = { running: 3, still: 9 };
/** What asking a condition in one frame may cost, ms, before it is asked of fewer particles. */
const QUESTION_BUDGET = 6;
/** Pixels to a side of the window around the one that is asked about: odd, so that it has a middle. */
const ASKED = 11;
/** What may be spent, in ms, on a past for a field that opens standing still. */
const WARM_LIMIT = 800;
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
  /** The same window as the GPU has it, or what stands in for one. Null when it cannot be read. */
  gpu: Promise<Uint8Array | null>;
  /** One shader's part in one event, or null when that frame is no longer known. */
  trace(event: PixelEvent, stage: PixelStage): Trace | null;
};

export type WatchReport = {
  /** For how many particles the condition holds now. */
  holding: number;
  /** How many are looked out for: a condition may be too much work to ask it of all. */
  asked: number;
  /** How far ahead has been looked, in frames, and what was found there. */
  ahead: number;
  next: Sighting | null;
  /** The field has just stopped at one: how long before it was known, in frames, and whether it holds on the GPU's own numbers. */
  stopped: { at: Sighting; foretold: number; reborn: boolean; gpu: Promise<boolean | null> } | null;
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

/** A stretch of time to come, or gone: in frames as long as they can be counted. */
export const sayFrames = (frames: number) => (frames < 30 ? `${frames} frame${frames === 1 ? '' : 's'}` : `${(frames * STEP).toFixed(1)}\u{a0}s`);

export type Session = {
  step(): void;
  /** Lets a while pass at once, so that a field that will stand still has a picture, and has been compared. */
  warm(): void;
  /** Where the followed particle is, in unit space, y up. */
  place(): { x: number; y: number };
  setRunning(running: boolean): void;
  setLanguage(language: Language): Promise<void>;
  /**
   * Puts another flow in force, on the GPU and here, between two frames. Rejects if this GPU will not
   * have it. False if yet another was asked for meanwhile, and this one never came into force.
   */
  enact(law: Law): Promise<boolean>;
  /**
   * Looks out for a condition, made for the language and the flow in force; another flow or language ends
   * it. The field stops by itself when the condition comes true. Null ends it as well.
   */
  watch(lookout: Lookout | null): void;
  /** What is drawn over the particles: the followed one with its path ahead, only its place, or nothing. */
  setMarks(marks: 'path' | 'place' | 'none'): void;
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

/** A window of a picture that is `across` pixels wide, as a copy. */
function cut(picture: Uint8Array, across: number, { x, y, width, height }: PixelWindow) {
  const pixels = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const from = ((y + row) * across + x) * 4;
    pixels.set(picture.subarray(from, from + width * 4), row * width * 4);
  }
  return pixels;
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
  let twin: Twin = await createTwin(language, PARTICLES);
  const context = overlay.getContext('2d')!;
  const pointer = restingPointer();
  let inside = false;
  let lastPoint: { x: number; y: number; at: number } | null = null;

  let gpu = renderer;
  /** What draws instead of a GPU: the same shaders, in WebAssembly, and the canvas they fill. */
  let standIn: { onto: CanvasRenderingContext2D; pipeline: Pipeline } | null = null;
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
  let repaints = 0;
  let marks: 'path' | 'place' | 'none' = 'path';
  let label = { font: '12px monospace', paper: [1, 1, 1] as FieldTheme['ink'] };
  /** The language asked for last: compiling takes a moment, and another may be wanted by then. */
  let wanted = language;
  /** The flow in force, unless it is the site's own, and how many have been asked for. */
  let law: Law | null = null;
  let laws = 0;
  let lookout: Lookout | null = null;
  /** What the lookout assumed no longer holds, so it has to start again from the present. */
  let astray = false;
  /** The frame at which the next stop was found. */
  let foundAt = 0;
  let searching = 0;
  /** Of how many particles the condition is asked, and what that costs, ms. */
  let asked = PARTICLES;
  let askMs = 0;

  const status = () => events.onStatus({ api: gpu?.api ?? null, language: twin.language, particles: active, frame, picked });

  /** Starts the twin again from the GPU's numbers, then replays the frames that passed meanwhile. */
  const adopt = (state: Float32Array, at: number) => {
    twin.state.set(state);
    for (const input of journal) if (input.frame > at) twin.advance(input, 0, active);
    drawn.at(-1)?.state.set(twin.state);
    epoch = at;
    astray = true;
    searchLater();
  };

  async function compare() {
    if (!gpu) return events.onReading?.(twin.state, active);
    if (reading) return;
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
    events.onReading?.(answer.state, active);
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
    // The field runs into what was foretold on the numbers from which it was foretold.
    if (at - started >= EPOCH && !lookout?.next) adopt(answer.state, at);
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
    upset();
    adopt(answer.state, answer.frame);
  }

  /** Keeps the frame just drawn, in the memory of one that no pixel remembers any more. */
  function remember(input: StepInput) {
    const [w, h] = gpu?.resolution ?? [overlay.width, overlay.height];
    if (drawn.length && (drawn[0].width !== w || drawn[0].height !== h)) drawn = []; // Resizing cleared the canvas.
    const state = drawn.length < MEMORY ? new Float32Array(PARTICLES * 4) : drawn.shift()!.state;
    state.set(twin.state);
    drawn.push({ frame: input.frame, state, dt: input.dt, width: w, height: h, colors: theme, opacity: OPACITY, input, law, ...(standIn && { count: active }) });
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
    events.onTrace(interpret(lookout?.watch.shader ?? twin.shader, { uniforms: uniformsFor(twin.language, latest), state: before, index: picked }).trace);
  }

  const emitMoment = () => latest && events.onMoment?.({ input: latest, particle: before.subarray(picked * 4, picked * 4 + 4), index: picked, state: before });

  const css = ([r, g, b]: FieldTheme['ink'], alpha: number) => `rgb(${r * 255} ${g * 255} ${b * 255} / ${alpha})`;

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
    if (marks === 'none') return;
    const holds = lookout?.at(frame);
    if (holds) {
      context.fillStyle = css(theme.accent, 1);
      context.beginPath();
      for (let i = 0; i < holds.length; i++) {
        if (!holds[i]) continue;
        // One that was reborn in this very frame is marked where it held, not where it is now.
        const [x, y] = place(twin.state[i * 4 + 2] ? twin.state : before, i * 4);
        context.rect(x - 1.5, y - 1.5, 3, 3);
      }
      context.fill();
    }
    for (const { index, points, length: known } of paths) {
      const chosen = index === picked;
      if (marks === 'place' && !chosen) continue;
      const length = marks === 'place' ? 1 : known;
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
    const next = lookout?.next;
    if (next && next.frame - frame <= HORIZON) drawPin({ ...next, missed: null }, next.frame > frame ? `here in ${sayFrames(next.frame - frame)}` : 'here, now');
    else if (pin && marks === 'path') drawPin(pin);
  }

  /** The pinned forecast: an open ring where the particle should come, filled in once it has. */
  function drawPin({ frame: due, x, y, missed }: Pin, said?: string) {
    // What leaves the picture does so just beyond its edge.
    const within = (value: number, size: number) => Math.max(10, Math.min(size - 10, value));
    const at = [within(x * width, width), within((1 - y) * height, height)] as const;
    context.strokeStyle = css(theme.ink, 1);
    context.lineWidth = 1.5;
    context.setLineDash(missed === null ? [3, 3] : []);
    context.beginPath();
    context.arc(...at, 9, 0, 7);
    context.stroke();
    context.setLineDash([]);

    const text = said ?? (missed === null ? `here in ${Math.max(0, due - frame)} frames` : `missed by ${formatPixels(missed)}`);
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

  /** Follows one particle from now on. */
  function follow(index: number) {
    picked = index;
    forget();
    look();
    emitMoment();
    emitTrace();
    status();
  }

  const report = (stopped: WatchReport['stopped'] = null) =>
    lookout && events.onWatch?.({ holding: lookout.at(frame)?.reduce((sum, each) => sum + each, 0) ?? 0, asked: Math.min(asked, active), ahead: lookout.reach - frame, next: lookout.next, stopped });

  /** One look, and what it cost. If that is too much, fewer particles are looked out for from the next time on. */
  function ask(look: () => void) {
    const start = performance.now();
    look();
    // One long pause may have been anybody's.
    askMs += (Math.min(performance.now() - start, QUESTION_BUDGET * 4) - askMs) * 0.1;
    if (askMs > QUESTION_BUDGET && asked > 256) [asked, askMs, astray] = [asked / 2, 0, true];
  }

  /** Starts the lookout from a state and the input that leads to the frame after it. */
  function begin(state: Float32Array, input: StepInput) {
    [astray, foundAt] = [false, 0];
    ask(() => lookout!.start(state, input, inside, Math.min(asked, active)));
  }

  /** The present is never overtaken: whatever happens in this frame is known before it is played. */
  function keepAhead(input: StepInput) {
    if (!lookout) return;
    if (astray) begin(before, input);
    else if (!lookout.next && lookout.reach < frame) ask(() => lookout!.advance());
  }

  /** Looks ahead for a while, and says so when there is something to say. */
  function search(budget: number) {
    if (!lookout) return;
    const until = performance.now() + budget;
    if (astray) {
      // For whom it holds in the frame on show, if that is not known yet. Then on from the present.
      if (latest?.frame === frame && !lookout.at(frame)) begin(before, latest);
      begin(twin.state, upcoming());
    }
    while (!astray && !lookout.next && lookout.reach - frame < HORIZON && performance.now() < until) ask(() => lookout!.advance());
    lookout.forget(frame - 1);
    if (!lookout.next || foundAt) return;
    foundAt = frame;
    // Whoever it will be, their way there is worth seeing.
    if (lookout.next.index !== picked) follow(lookout.next.index);
  }

  /** While the field stands still there is more time to look, and nobody else to ask for it. */
  function searchOn() {
    cancelAnimationFrame(searching);
    if (running || disposed || !lookout) return;
    search(SEARCH_BUDGET.still);
    draw();
    report();
    if (astray || (!lookout.next && lookout.reach - frame < HORIZON)) searchLater();
  }

  /** Once a frame, however often it is asked for. */
  function searchLater() {
    cancelAnimationFrame(searching);
    if (!running && lookout) searching = requestAnimationFrame(searchOn);
  }

  const aspect = () => (gpu ? gpu.resolution[0] / gpu.resolution[1] : width / height);

  /** What the next step will be given, if the visitor does nothing. */
  function upcoming(): StepInput {
    const next = { ...pointer };
    easePointer(next, inside, STEP);
    return { time: time + STEP, dt: STEP, aspect: aspect(), frame: frame + 1, count: PARTICLES, pointer: next };
  }

  /** The GPU's particles as they are before the frame of the stop, on which its own answer rests. */
  async function askGpu({ watch, next }: Lookout, input: StepInput): Promise<boolean | null> {
    const answer = gpu && (await read(gpu).catch(() => null));
    return answer?.frame === input.frame - 1 ? holdsFor(watch, input, answer.state, next!.index) : null;
  }

  /** The next frame begins. */
  function enter(): StepInput {
    const input = (latest = upcoming());
    Object.assign(pointer, input.pointer);
    ({ time, frame } = input);
    before.set(twin.state);
    return input;
  }

  /** It is played, on both sides. */
  function play(input: StepInput) {
    gpu?.frame(input);
    const start = performance.now();
    twin.advance(input, 0, active);
    twinMs += (performance.now() - start - twinMs) * 0.05;
    if (twinMs > TWIN_BUDGET && active > 256) {
      active /= 2;
      astray = true;
      twinMs = 0;
      if (picked >= active) {
        picked %= active;
        forget();
      }
    }
    if (reading) journal.push(input);
    remember(input);
    paint();
  }

  function step() {
    const goesOn = !!lookout?.next && lookout.next.frame <= frame;
    if (goesOn) [lookout!.next, foundAt] = [null, 0];
    const input = enter();
    keepAhead(input);
    const due = lookout?.next?.frame === frame ? askGpu(lookout, input) : null;
    play(input);
    look();
    search(running ? SEARCH_BUDGET.running : 0);
    const met = lookout?.next?.frame === frame && lookout.next;
    if (met) {
      picked = met.index;
      running = false;
      cancelAnimationFrame(handle);
      report({ at: met, foretold: frame - foundAt, reborn: !twin.state[met.index * 4 + 2], gpu: due ?? Promise.resolve(null) });
    }
    draw();
    emitMoment();
    if (!running || goesOn || frame % TRACE_EVERY === 0) {
      emitTrace();
      status();
      if (!met) report();
    }
    if (!running && !met) searchOn();
    if (frame % READ_EVERY === 0) void compare();
  }

  /** Draws the twin's particles, where there is no GPU to draw its own. */
  function paint() {
    if (!standIn) return;
    const { pipeline } = standIn;
    pipeline.state.set(twin.state);
    pipeline.draw(active, { dt: STEP, colors: theme, opacity: OPACITY });
    show();
  }

  function show() {
    if (!standIn) return;
    const { onto, pipeline } = standIn;
    onto.putImageData(new ImageData(pipeline.shown, onto.canvas.width, onto.canvas.height), 0, 0);
  }

  /**
   * Ink that lies on the picture stays as it was. While the field runs it fades within seconds. If it
   * stands still, the kept frames are drawn once more, without the GPU, which is given the result.
   */
  async function repaint() {
    const mine = ++repaints;
    const painter = standIn?.pipeline ?? (await (await import('../field/software.ts')).createPipeline(PARTICLES));
    const [first] = drawn;
    if (disposed || running || mine !== repaints || !first) return;
    painter.resize(first.width, first.height);
    drawn.forEach((kept, i) => {
      kept.colors = theme;
      painter.state.set(kept.state);
      painter.draw(active, kept, i < drawn.length - 1);
    });
    if (standIn) show();
    else gpu?.setPicture?.(painter.picture);
    events.onRepaint?.();
  }

  function sizeStandIn() {
    if (!standIn) return;
    const { onto: { canvas }, pipeline } = standIn;
    [canvas.width, canvas.height] = [Math.max(1, Math.round(width * dpr)), Math.max(1, Math.round(height * dpr))];
    pipeline.resize(canvas.width, canvas.height);
  }

  async function takeOver() {
    const pipeline = await (await import('../field/software.ts')).createPipeline(PARTICLES);
    if (disposed) return;
    drawn = []; // It begins with a blank canvas.
    standIn = { onto: plainCanvas().getContext('2d')!, pipeline };
    standIn.onto.canvas.addEventListener('contextrestored', show); // Lost with a GPU, even though none was asked for.
    sizeStandIn();
    if (!latest) return;
    // Paused or not, there is a picture at once.
    remember(latest);
    paint();
    look();
    draw();
  }

  let last = 0;
  const tick = (now: number) => {
    handle = requestAnimationFrame(tick);
    // A fixed step on any display: 120 Hz panels skip every other callback, slow ones run slow.
    if (now - last < 1000 * STEP - 2) return;
    last = now;
    step();
  };

  /** The pointer moved, or the size did: nothing foreseen applies any more. */
  const upset = () => {
    forget();
    astray = true;
    // Stopped at one, there is time: what comes after it is looked for when the field goes on.
    if (!lookout || lookout.next?.frame === frame) return;
    [lookout.next, foundAt] = [null, 0];
    searchLater();
  };

  /** Another particle is followed: what was foreseen of the last one no longer matters. */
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
      events.onAgreement(null, 0);
      takeOver().catch(() => {}); // Then the numbers go on without a picture.
    } else void resume(true);
    status();
  });
  overlay.addEventListener('contextrestored', draw);
  if (!gpu) await takeOver().catch(() => {});
  gpu?.setOpacity(OPACITY);
  const first = gpu && (await read(gpu));
  if (first) {
    frame = first.frame;
    adopt(first.state, first.frame);
  } else for (let i = 0; i < twin.state.length; i++) twin.state[i] = Math.random();
  picked = Math.floor(Math.random() * active);

  return {
    step,
    warm() {
      const until = performance.now() + WARM_LIMIT;
      for (let i = 1; i < MEMORY && performance.now() < until; i++) play(enter());
      step();
      void compare();
    },
    place: () => ({ x: twin.state[picked * 4], y: twin.state[picked * 4 + 1] }),
    setRunning(next) {
      if (next === running || disposed) return;
      running = next;
      if (running) handle = requestAnimationFrame(tick);
      else {
        cancelAnimationFrame(handle);
        searchOn();
      }
    },
    async setLanguage(next) {
      wanted = next;
      if (next === twin.language) return;
      const mine = laws;
      const other = await createTwin(next, PARTICLES, law?.shader[next]);
      if (disposed || wanted !== next || mine !== laws) return;
      other.state.set(twin.state);
      twin = other;
      lookout = null;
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
      lookout = null;
      // Another flow, another cost: what the last one could not keep up with is tried again.
      [active, twinMs, ahead, lookMs] = [PARTICLES, 0, AHEAD, 0];
      forget();
      void resume(false); // A reading on its way was of the old flow.
      emitTrace();
      status();
      return true;
    },
    watch(next) {
      lookout = next;
      [astray, foundAt, asked, askMs] = [true, 0, PARTICLES, 0];
      if (running) return;
      searchOn();
      draw();
      emitTrace();
    },
    setMarks(next) {
      marks = next;
      draw();
    },
    setTheme(next, nextLabel) {
      theme = next;
      label = nextLabel;
      gpu?.setColors(next);
      draw();
      if (!running && drawn.length) void repaint().catch(() => {}); // Then it changes with the next frames.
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
      sizeStandIn();
      upset();
      draw();
    },
    point(x, y, within) {
      const now = performance.now();
      // Once it has left, its force fades where it last was.
      if (within) movePointer(pointer, x, y, lastPoint, now - (lastPoint?.at ?? now), width / height);
      inside = within;
      lastPoint = within ? { x, y, at: now } : null;
      upset();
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
      const play = () => replay(frames, window, asked, spoken, { api: gpu?.api ?? 'wasm', steps: GRID });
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
        gpu: gpu ? read(gpu, window).then((answer) => (answer?.frame === now.frame ? answer.pixels : null)) : Promise.resolve(standIn && cut(standIn.pipeline.picture, now.width, window)),
        trace(event, stage) {
          const at = frames.findIndex((frame) => frame.frame === event.frame);
          if (at < 0) return null;
          if (event.particle === null || stage !== 'update') return explain(event, frames[at], asked, stage === 'update' ? 'fade' : stage, spoken);
          if (!at) return null;
          // The flow that moved it, which another may have replaced since.
          const own = frames[at].law === law ? shader : (frames[at].law?.shader[spoken] ?? compileField(spoken));
          return interpret(own, { uniforms: uniformsFor(spoken, frames[at].input), state: frames[at - 1].state, index: event.particle }).trace;
        },
      };
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(handle);
      cancelAnimationFrame(searching);
      overlay.removeEventListener('contextrestored', draw);
      renderer?.dispose();
    },
  };
}
