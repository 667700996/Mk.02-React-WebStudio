/**
 * # Field without a GPU
 *
 * Some machines have no WebGPU and no WebGL: the driver is on a blocklist, or graphics acceleration is
 * switched off. The field runs there all the same. The site's compiler turns its four shaders into
 * one WebAssembly module, and what a GPU does between them is written out here.
 *
 * Per frame, in the order a GPU would:
 *
 * 1. **Move** — the simulation, four particles at a time.
 * 2. **Fade** — the last picture, dimmed, four pixels at a time. Blank ones are passed over.
 * 3. **Place** — the vertex and the fragment shader, for the place, size and ink of every point.
 * 4. **Rasterise and blend** — which pixels a point covers, and its ink laid over theirs. No shader
 *    says how, so this is ordinary code, with OpenGL's rules.
 * 5. **Show** — the colours are divided by their alpha, as a 2D canvas wants them, and copied to it.
 *
 * It is the same picture, not a simpler one: byte for byte what the interpreter draws (see
 * `picture.ts`), which is held to pictures from real GPUs.
 */

import { compileGlsl } from '../shader/glsl.ts';
import type { Shader } from '../shader/ir.ts';
import { assemble, imports, LANES, PAGE, STATE_OFFSET, write, type Part } from '../shader/wasm.ts';
import { byte, fitWithin, look, pointSize, type FieldColors, type FieldRenderer, type FrameInput } from './backend.ts';
import { tiers } from './governor.ts';
import { fadeFragment, pointsFragment, pointsVertex, straightenFragment, updateVertex } from './shaders.ts';

type Canvas = HTMLCanvasElement | OffscreenCanvas;
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Corners are rounded to this fraction of a pixel first, as on hardware. */
const GRID = 256;
/** A larger picture would only be slower. */
const LARGEST = 4096;

const fractions = Float64Array.from({ length: 256 }, (_, value) => value / 255);

export type Look = { dt: number; colors: FieldColors; opacity: number };

/** The pipeline on its own: particles in, picture out. */
export async function createPipeline(capacity: number, simulation: Shader = compileGlsl(updateVertex)) {
  const [vertex, fragment] = [compileGlsl(pointsVertex, 'vertex'), compileGlsl(pointsFragment, 'fragment')];
  const [fade, show] = [compileGlsl(fadeFragment, 'fragment'), compileGlsl(straightenFragment, 'fragment')];
  const parts = { move: { does: 'move', shader: simulation }, place: { does: 'place', vertex, fragment }, fade: { does: 'paint', shader: fade }, show: { does: 'paint', shader: show } } satisfies Record<string, Part>;
  const { bytes, at } = assemble(parts, capacity);
  const { instance } = await WebAssembly.instantiate(bytes, imports);
  const run = instance.exports as { memory: WebAssembly.Memory } & Record<'move' | 'place', (first: number, end: number) => void> & Record<'fade' | 'show', (from: number, target: number, end: number) => void>;
  const { memory } = run;
  const set = (shader: Shader, values: Record<string, readonly number[]>) => {
    for (const name in values) write(memory.buffer as ArrayBuffer, shader, name, values[name], at.uniforms);
  };

  let [width, height] = [0, 0];
  let views = survey();

  /** What lies where. Asked again whenever the memory has grown, because the old views are then empty. */
  function survey() {
    const buffer = memory.buffer as ArrayBuffer;
    const block = Math.ceil(capacity / LANES) * LANES * 4;
    const size = width * height * 4;
    return {
      state: new Float32Array(buffer, STATE_OFFSET, block),
      points: new Float32Array(buffer, at.points, block),
      inks: new Float32Array(buffer, at.inks, block),
      picture: new Uint8Array(buffer, at.end, size),
      shown: new Uint8ClampedArray(buffer, at.end + size, size),
    };
  }

  /** Lays each point's ink over the pixels whose centres it covers. */
  function deposit(count: number) {
    const { points, inks, picture } = views;
    for (let i = 0; i < count * 4; i += 4) {
      const alpha = inks[i + 3];
      const w = points[i + 2];
      const x = ((points[i] / w + 1) / 2) * width;
      const y = ((1 - points[i + 1] / w) / 2) * height;
      // OpenGL drops a point whose centre is off the canvas, whole.
      if (!alpha || !(x >= 0 && y >= 0 && x <= width && y <= height)) continue;
      const half = points[i + 3] / 2;
      const left = Math.max(0, Math.ceil(Math.round((x - half) * GRID) / GRID - 0.5));
      const right = Math.min(width, Math.ceil(Math.round((x + half) * GRID) / GRID - 0.5));
      // A centre on an edge belongs to the point on one side of it, and OpenGL counts rows from below.
      const top = Math.max(0, Math.floor(Math.round((y - half) * GRID) / GRID - 0.5) + 1);
      const bottom = Math.min(height, Math.floor(Math.round((y + half) * GRID) / GRID - 0.5) + 1);
      const through = 1 - alpha;
      for (let row = top; row < bottom; row++) {
        for (let k = (row * width + left) * 4; k < (row * width + right) * 4; k++) {
          picture[k] = byte(inks[i + (k & 3)] + fractions[picture[k]] * through);
        }
      }
    }
  }

  return {
    get state() {
      return views.state;
    },
    /** Red, green, blue and alpha, the colours multiplied by it: rows from the top. */
    get picture() {
      return views.picture;
    },
    /** The same as a canvas wants it, once drawn. */
    get shown() {
      return views.shown;
    },
    /** Starts a picture of another size: from blank, or from what there was, stretched. */
    resize(w: number, h: number, keep = false) {
      const old = { width, height, texels: keep ? new Uint32Array(views.picture.slice().buffer) : null };
      [width, height] = [w, h];
      const missing = at.end + 2 * w * h * 4 - memory.buffer.byteLength;
      if (missing > 0) memory.grow(Math.ceil(missing / PAGE));
      views = survey();
      if (!old.texels) return void views.picture.fill(0);
      const texels = new Uint32Array(memory.buffer, at.end, w * h);
      for (let y = 0, i = 0; y < h; y++) {
        const row = Math.floor((y * old.height) / h) * old.width;
        for (let x = 0; x < w; x++) texels[i++] = old.texels[row + Math.floor((x * old.width) / w)];
      }
    },
    move(uniforms: Record<string, readonly number[]>, count: number) {
      set(simulation, uniforms);
      run.move(0, count);
    },
    /** `unseen`: the picture is made, but not what a canvas would want of it. */
    draw(count: number, { dt, colors, opacity }: Look, unseen = false) {
      const end = at.end + width * height * 4;
      set(fade, { u_decay: [Math.pow(look.persistence, dt)] });
      set(vertex, { u_pointSize: [pointSize(height)], u_accentRatio: [look.accentRatio] });
      set(fragment, { u_ink: colors.ink, u_accent: colors.accent, u_opacity: [opacity] });
      run.fade(at.end, at.end, end);
      run.place(0, count);
      deposit(count);
      if (!unseen) run.show(at.end, end, end);
    },
  };
}

export type Pipeline = Awaited<ReturnType<typeof createPipeline>>;

/** What a step of a visitor's flow may take for the particles of the lowest tier, in ms. */
const HEAVIEST_STEP = 8;

/** Everything that a renderer on a GPU can do, without one. Rejects where WebAssembly has no vectors. */
export async function createSoftwareRenderer(canvas: Canvas, capacity: number): Promise<FieldRenderer | null> {
  let pipeline = await createPipeline(capacity);
  // The last step, so that a failure before it leaves the canvas free.
  const context = canvas.getContext('2d') as Context | null;
  if (!context) return null;

  for (let i = 0; i < capacity * 4; i++) pipeline.state[i] = Math.random();
  let count = capacity;
  let [width, height] = [1, 1];
  let colors: FieldColors = { ink: [0.07, 0.07, 0.07], accent: [1, 0.31, 0] };
  let opacity = 0.1;
  let frameIndex = 0;
  pipeline.resize(width, height);

  const show = () => {
    if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
    context.putImageData(new ImageData(pipeline.shown, width, height), 0, 0);
  };
  // A browser may keep even this canvas on a GPU, and lose it there. The picture is still here.
  canvas.addEventListener('contextrestored', show);

  return {
    api: 'wasm',
    capacity,
    gpuTimer: true,
    lost: false,
    maxDimension: LARGEST,
    watch() {}, // Nothing here can be lost.
    get count() {
      return count;
    },
    get resolution() {
      return [width, height] as const;
    },
    setCount(next) {
      count = Math.max(1, Math.min(capacity, next));
    },
    setColors(next) {
      colors = next;
    },
    setOpacity(next) {
      opacity = Math.max(0, Math.min(1, next));
    },
    resize(nextWidth, nextHeight) {
      const [w, h] = fitWithin(nextWidth, nextHeight, LARGEST);
      if (w === width && h === height) return;
      [width, height] = [w, h];
      pipeline.resize(w, h, true); // The canvas follows with the next picture, so it is never blank.
    },
    frame({ time, dt, pointer, unseen }: FrameInput) {
      const started = performance.now();
      frameIndex = (frameIndex + 1) >>> 0;
      pipeline.move({
        u_time: [time],
        u_dt: [dt],
        u_aspect: [width / height],
        u_pointer: [pointer.x, pointer.y, pointer.strength],
        u_pointerVelocity: [pointer.vx, pointer.vy],
        u_frame: [frameIndex],
      }, count);
      pipeline.draw(count, { dt, colors, opacity }, unseen);
      if (!unseen) show();
      return performance.now() - started;
    },
    async prepare({ glsl }) {
      const next = await createPipeline(capacity, compileGlsl(glsl));
      // A GPU shrugs at a hundred sines, and a processor does not. The best of three, because the first is compiled in passing.
      const trials = [0, 1, 2].map(() => {
        const started = performance.now();
        next.move({ u_aspect: [1] }, Math.min(capacity, tiers[0].particles));
        return performance.now() - started;
      });
      if (Math.min(...trials) > HEAVIEST_STEP) throw new Error('This flow is too much for a processor.');
      return () => {
        next.resize(width, height);
        next.state.set(pipeline.state);
        next.picture.set(pipeline.picture);
        pipeline = next;
      };
    },
    contents: () => null,
    dispose() {
      canvas.removeEventListener('contextrestored', show);
      context.clearRect(0, 0, width, height);
    },
  };
}
