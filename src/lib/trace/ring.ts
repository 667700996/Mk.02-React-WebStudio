/**
 * # A ring in the flow
 *
 * The folds are a claim about the future, so here is a way to check one. A ring of particles is
 * dropped into the flow. From each of them a short way leads to the next, and the derivative says
 * long before what will become of every way, and so how long the whole ring will be. The simulation
 * itself carries the particles along, one by one and without any derivative, and has the last word.
 */

import { easePointer } from '../field/pointer.ts';
import { updateVertex } from '../field/shaders.ts';
import { carry } from '../shader/derive.ts';
import { compileGlsl } from '../shader/glsl.ts';
import type { Shader } from '../shader/ir.ts';
import { load, type Program } from '../shader/wasm.ts';
import { endless } from './folds.ts';
import { pause } from './screen.ts';
import { uniformsFor, type StepInput } from './twin.ts';

const POINTS = 512;
/** Milliseconds of forecasting in one go: the field goes on moving meanwhile, and the forecast is there before much has come of it. */
const SLICE = 12;
/** Of the ring, as a share of the field's height. */
const RADIUS = 0.012;

export type Ring = {
  /** The points now, x and y in turn. */
  points: Float32Array;
  /** How many times as long as at first: so far, and as foretold for `seconds`. Null until that is worked out. */
  stretched: number;
  foretold: number | null;
  /** Settles when it is. */
  forecast: Promise<void>;
  seconds: number;
  age: number;
  advance(input: StepInput): void;
  forget(): void;
};

/** Each flow is compiled once. */
const engines = new WeakMap<Shader, Promise<Record<'step' | 'both', Program>>>();
const SHIPPED = compileGlsl(updateVertex);

/** Drops a ring at a place in unit space, and foretells its length `seconds` from here. */
export async function dropRing(input: StepInput, x: number, y: number, seconds: number, flow: Shader = SHIPPED): Promise<Ring> {
  if (!engines.has(flow)) {
    const shader = endless(flow);
    engines.set(flow, Promise.all([load(shader, POINTS), load(carry(shader), POINTS)]).then(([step, both]) => ({ step, both })));
  }
  const { step, both } = await engines.get(flow)!;
  const { aspect } = input;

  const run = (program: Program, state: Float32Array, now: StepInput) => {
    const uniforms = uniformsFor('glsl', now);
    for (const name in uniforms) program.set(name, uniforms[name]);
    program.state.set(state);
    program.run(0, POINTS);
    state.set(program.state.subarray(0, state.length));
  };

  // A place on the ring, and the way along it to the next.
  const ways = new Float32Array(POINTS * 4);
  const state = new Float32Array(POINTS * 4);
  for (let i = 0; i < POINTS; i++) {
    const turn = (2 * Math.PI * i) / POINTS;
    const [cos, sin, arc] = [Math.cos(turn), Math.sin(turn), (2 * Math.PI * RADIUS) / POINTS];
    ways.set([x + (RADIUS * cos) / aspect, y + RADIUS * sin, (-sin * arc) / aspect, cos * arc], i * 4);
    state.set([ways[i * 4], ways[i * 4 + 1], 0, 0.5], i * 4);
  }
  const lengthFrom = (read: (i: number) => readonly [number, number]) => {
    let length = 0;
    for (let i = 0; i < POINTS; i++) {
      const [dx, dy] = read(i);
      length += Math.hypot(dx * aspect, dy);
    }
    return length / (2 * Math.PI * RADIUS);
  };

  let wanted = true;
  async function foretell() {
    const pointer = { ...input.pointer };
    let since = performance.now();
    for (let i = 1; i <= Math.round(seconds / input.dt); i++) {
      easePointer(pointer, false, input.dt);
      run(both, ways, { ...input, time: input.time + i * input.dt, pointer });
      if (performance.now() - since < SLICE) continue;
      await pause(0);
      if (!wanted) return;
      since = performance.now();
    }
    ring.foretold = lengthFrom((i) => [ways[i * 4 + 2], ways[i * 4 + 3]]);
  }

  const ring: Ring = {
    points: new Float32Array(POINTS * 2),
    stretched: 1,
    foretold: null,
    forecast: Promise.resolve(),
    seconds,
    age: 0,
    advance(now) {
      run(step, state, { ...now, aspect });
      ring.age += now.dt;
      settle();
    },
    forget() {
      wanted = false;
    },
  };
  function settle() {
    for (let i = 0; i < POINTS; i++) {
      state[i * 4 + 2] = 0; // Nobody ages here.
      ring.points[i * 2] = state[i * 4];
      ring.points[i * 2 + 1] = state[i * 4 + 1];
    }
    ring.stretched = lengthFrom((i) => {
      const next = ((i + 1) % POINTS) * 2;
      return [ring.points[next] - ring.points[i * 2], ring.points[next + 1] - ring.points[i * 2 + 1]];
    });
  }
  settle();
  ring.forecast = foretell();
  return ring;
}
