/**
 * # Twin
 *
 * The particle field a second time, on the CPU, compiled from the very strings the GPU is given.
 * Fed the same uniforms in the same order it stays about a thousandth of a pixel from the GPU, in
 * the median; a last bit rounded differently grows slowly, until the particle dies and starts
 * afresh. Because it is only memory and arithmetic, the twin can do what the GPU cannot: be read
 * at any moment, or run ahead of time.
 */

import type { FrameInput } from '../field/backend.ts';
import { easePointer } from '../field/pointer.ts';
import { updateVertex } from '../field/shaders.ts';
import { simulate } from '../field/wgsl.ts';
import { compileGlsl } from '../shader/glsl.ts';
import type { Shader } from '../shader/ir.ts';
import { generate, LANES, load, type Program } from '../shader/wasm.ts';
import { compileWgsl } from '../shader/wgsl.ts';

export type Language = 'glsl' | 'wgsl';

/** Everything a dispatch depends on besides the particles themselves. */
export type StepInput = FrameInput & { aspect: number; frame: number; count: number };

export const compileField = (language: Language): Shader => (language === 'glsl' ? compileGlsl(updateVertex) : compileWgsl(simulate));

/** The same input under the names each language gives it, as the two renderers set them. */
export function uniformsFor(language: Language, { time, dt, aspect, pointer, frame, count }: StepInput): Record<string, number[]> {
  return language === 'glsl'
    ? {
        u_time: [time],
        u_dt: [dt],
        u_aspect: [aspect],
        u_pointer: [pointer.x, pointer.y, pointer.strength],
        u_pointerVelocity: [pointer.vx, pointer.vy],
        u_frame: [frame],
      }
    : {
        'sim.time': [time],
        'sim.dt': [dt],
        'sim.aspect': [aspect],
        'sim.count': [count],
        'sim.pointer': [pointer.x, pointer.y, pointer.strength, 0],
        'sim.velocity': [pointer.vx, pointer.vy, 0, 0],
        'sim.frame': [frame],
      };
}

export type Twin = {
  language: Language;
  shader: Shader;
  state: Program['state'];
  /** Advances particles `first` to `end` by one frame. */
  advance(input: StepInput, first: number, end: number): void;
  /** Runs one group of four particles `steps` frames ahead, leaving the twin where it is. */
  foresee(input: StepInput, inside: boolean, index: number, steps: number): Path[];
};

/** A particle's way ahead: x and y by step, in unit space, up to the end of its life. */
export type Path = { index: number; points: Float32Array; length: number };

export async function createTwin(language: Language, capacity: number, shader = compileField(language)): Promise<Twin> {
  const bytes = generate(shader, capacity);
  // Two memories for one program: looking ahead must not disturb the present.
  const [present, ahead] = await Promise.all([load(shader, capacity, bytes), load(shader, capacity, bytes)]);
  const run = (program: Program, input: StepInput, first: number, end: number) => {
    const uniforms = uniformsFor(language, input);
    for (const name in uniforms) program.set(name, uniforms[name]);
    program.run(first, end);
  };

  return {
    language,
    shader,
    state: present.state,
    advance: (input, first, end) => run(present, input, first, end),

    foresee(input, inside, index, steps) {
      const first = index - (index % LANES);
      const from = first * 4;
      ahead.state.set(present.state.subarray(from, from + LANES * 4), from);
      const paths = Array.from({ length: LANES }, (_, lane): Path => {
        const points = new Float32Array((steps + 1) * 2);
        points.set(present.state.subarray(from + lane * 4, from + lane * 4 + 2));
        return { index: first + lane, points, length: 1 };
      });
      const ages = paths.map((_, lane) => present.state[from + lane * 4 + 2]);
      const pointer = { ...input.pointer };
      let { time, frame } = input;

      for (let step = 1; step <= steps; step++) {
        // The one thing nobody can compute is the visitor: assume the pointer stays where it is.
        easePointer(pointer, inside, input.dt);
        time += input.dt;
        frame += 1;
        run(ahead, { ...input, time, frame, pointer }, first, first + LANES);
        paths.forEach((path, lane) => {
          const at = from + lane * 4;
          const age = ahead.state[at + 2];
          if (path.length === step && age > ages[lane]) {
            path.points.set(ahead.state.subarray(at, at + 2), step * 2);
            path.length += 1;
          }
          ages[lane] = age;
        });
      }
      return paths;
    },
  };
}

export type Agreement = {
  particles: number;
  /** Distance between the two, in pixels of the given size. */
  median: number;
  p99: number;
  max: number;
  /** Share of particles whose four numbers are identical to the last bit. */
  exact: number;
  /** Particles that were reborn on one side and not on the other: a different life, not an error of position. */
  strays: number;
};

/** A particle ages by at least 1/660 a frame at 60 Hz, so ages this far apart are a frame apart. */
const SAME_LIFE = 1e-3;

export function compareStates(a: ArrayLike<number>, b: ArrayLike<number>, particles: number, width: number, height: number): Agreement {
  const distances: number[] = [];
  const somewhere = (state: ArrayLike<number>, at: number) => Number.isFinite(state[at]) && Number.isFinite(state[at + 1]);
  let exact = 0;
  let strays = 0;
  for (let i = 0; i < particles; i++) {
    const at = i * 4;
    // A flow without a value at some place sends particles nowhere. If both agree on that, there is nothing to measure.
    const [here, there] = [somewhere(a, at), somewhere(b, at)];
    if (!here && !there) continue;
    distances.push(here && there ? Math.hypot((a[at] - b[at]) * width, (a[at + 1] - b[at + 1]) * height) : Infinity);
    if (a[at] === b[at] && a[at + 1] === b[at + 1] && a[at + 2] === b[at + 2] && a[at + 3] === b[at + 3]) exact += 1;
    if (Math.abs(a[at + 2] - b[at + 2]) > SAME_LIFE) strays += 1;
  }
  distances.sort((x, y) => x - y);
  const rank = (p: number) => distances[Math.floor(p * (distances.length - 1))] ?? NaN;
  return { particles, median: rank(0.5), p99: rank(0.99), max: rank(1), exact: exact / particles, strays };
}
