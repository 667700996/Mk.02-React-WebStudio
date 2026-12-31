/** What a trace session needs of a browser, made of nothing. */
import type { FieldRenderer, FieldRendererEvent, Simulation } from '../../src/lib/field/backend.ts';
import type { FieldReading, PixelWindow } from '../../src/lib/field/read.ts';
import { compileGlsl } from '../../src/lib/shader/glsl.ts';
import { PARTICLES } from '../../src/lib/trace/session.ts';
import { createTwin, type StepInput } from '../../src/lib/trace/twin.ts';
import type { Random } from './property.ts';

export const randomStates = (random: Random, particles: number) => Float32Array.from({ length: particles * 4 }, () => random());

export const turns = async (count: number) => {
  for (let i = 0; i < count; i++) await new Promise((resolve) => setImmediate(resolve));
};

/** A GPU that is really the other language's twin, with a frame count of its own and a way to lose it all. */
export async function fakeGpu(random: Random) {
  let twin = await createTwin('glsl', PARTICLES);
  const seed = () => twin.state.set(randomStates(random, PARTICLES));
  let frame = 0;
  let lost = false;
  const pictures: Uint8Array[] = [];
  let listener: (event: FieldRendererEvent) => void = () => {};
  seed();
  const renderer = {
    api: 'webgl2',
    resolution: [300, 200],
    watch: (next: typeof listener) => (listener = next),
    frame(input: StepInput) {
      if (lost) return null;
      frame += 1;
      twin.advance({ ...input, frame }, 0, PARTICLES);
      return null;
    },
    async prepare({ glsl }: Simulation) {
      if (glsl.includes('refuse')) throw new Error('refused');
      const next = await createTwin('glsl', PARTICLES, compileGlsl(glsl));
      await turns(3);
      return () => {
        next.state.set(twin.state);
        twin = next;
      };
    },
    setPicture: (pixels: Uint8Array) => void pictures.push(pixels.slice()),
    resize: () => {},
    setColors: () => {},
    setOpacity: () => {},
    dispose: () => {},
  } as unknown as FieldRenderer;
  return {
    renderer,
    /** What was laid on it from outside. */
    pictures,
    // Slow on purpose: the answer is about a frame that has already passed. Turns of the event loop, not
    // milliseconds, so a busy machine changes nothing.
    async read(_: FieldRenderer, window: PixelWindow | null = null): Promise<FieldReading | null> {
      if (lost) return null;
      const answer = { frame, state: twin.state.slice(), pixels: window && new Uint8Array(window.width * window.height * 4) };
      await turns(5);
      return answer;
    },
    lose: () => (lost = true),
    restore() {
      lost = false;
      seed();
      listener('restored');
    },
    fail: () => ((lost = true), listener('failed')),
  };
}

const brush: unknown = new Proxy(() => {}, { get: () => brush, set: () => true, apply: () => brush });

/** A canvas that takes any drawing and keeps none. `seen` is told what is drawn. */
export function canvas(seen?: (what: string, given: unknown[]) => void) {
  const told = (key: string | symbol) => (...given: unknown[]) => (seen!(String(key), given), brush);
  const made = { width: 1, height: 1, addEventListener() {}, removeEventListener() {}, getContext: () => new Proxy({}, { get: (_, key) => (key === 'canvas' ? made : seen ? told(key) : brush), set: () => true }) };
  return made as unknown as HTMLCanvasElement;
}

/** The browser's globals. `frames` holds what asked for the next frame. */
export function browser() {
  const frames = new Map<number, FrameRequestCallback>();
  let handle = 0;
  globalThis.requestAnimationFrame = (callback) => (frames.set(++handle, callback), handle);
  globalThis.cancelAnimationFrame = (which) => void frames.delete(which);
  globalThis.ImageData = class {} as unknown as typeof ImageData;
  return { frames };
}
