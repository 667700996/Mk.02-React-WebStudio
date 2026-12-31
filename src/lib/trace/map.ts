/**
 * # Value map
 *
 * A debugger shows what a line gave for one particle. This shows what it would give everywhere: the
 * chosen statement's probe (see `probe.ts`) is written out as a fragment shader, and the GPU runs it
 * once for each pixel, as if the followed particle stood there. A number becomes a landscape, with
 * contours, and one contour in colour: everywhere on it the particle would have got the number it has.
 *
 * How high the landscape goes is asked of the CPU, which runs the same probe on a coarse grid.
 */

import type { FieldTheme } from '../field/protocol.ts';
import type { Shader } from '../shader/ir.ts';
import { OWN_INDEX, probe, type Target } from '../shader/probe.ts';
import { load, type Program } from '../shader/wasm.ts';
import { typeName, uniformName, writeFunctions } from '../shader/write.ts';
import { link } from './screen.ts';
import { uniformsFor, type StepInput } from './twin.ts';

/** What the followed particle was given in the latest step. */
export type Moment = { input: StepInput; particle: ArrayLike<number>; index: number; /** All particles, as they were before the step. */ state?: Float32Array };

export type Reading = {
  /** The lowest and highest value on the grid, or null when no place reaches the statement. */
  range: [number, number] | null;
  /** The followed particle's own value, or null when it was led past. */
  here: number | null;
};

const SIDE = 32;
/** Places asked for the range, and one for the particle itself. */
const PLACES = SIDE * SIDE + 1;
/** Contours between the lowest and the highest value. */
const CONTOURS = 12;
/** Pixels the map may have: it runs the whole field shader for each, every frame. */
const PIXELS = 500_000;

/** The map's own names, which no part of the shader may take. */
const OURS = ['u_size', 'u_particle', 'u_range', 'u_inkColor', 'u_accentColor', 'color', 'asked', 'answer', 'ask', 'ask_at'];

/** Pictures the probe as a fragment shader that a WebGL2 context can run, whichever language it came from. */
function mapShader(cut: Shader): string {
  const functions = writeFunctions({ ...cut.entry, name: 'ask' }, 'glsl', { particle: 'asked', index: '0', result: 'answer', avoid: [...cut.uniforms.map(uniformName), ...OURS] }, uniformName);
  return `#version 300 es
precision highp float;
precision highp int;

${cut.uniforms.map((variable) => `uniform ${typeName(variable.type, 'glsl')} ${uniformName(variable)};`).join('\n')}
uniform vec2 u_size;
uniform vec4 u_particle;
uniform vec3 u_range;    // Lowest, highest, and the particle's own.
uniform vec3 u_inkColor;
uniform vec3 u_accentColor;
out vec4 color;

vec4 asked;
vec4 answer;

${functions}

vec2 ask_at(vec2 pixel) {
  asked = vec4(pixel / u_size, u_particle.zw);
  answer = vec4(0.0);
  ask();
  return answer.xy;
}

void main() {
  vec2 found = ask_at(gl_FragCoord.xy);
  float value = found.x;
  vec2 uphill = vec2(dFdx(value), dFdy(value));
  float slope = abs(uphill.x) + abs(uphill.y);
  if (found.y < 0.5) {
    // Never computed here: ruled paper.
    float ruled = step(fract((gl_FragCoord.x + gl_FragCoord.y) / 9.0), 0.12) * 0.22;
    color = vec4(u_inkColor * ruled, ruled);
    return;
  }
  float span = max(u_range.y - u_range.x, 1e-30);
  float place = (value - u_range.x) / span;
  float height = clamp(place, 0.0, 1.0);
  float steps = place * ${CONTOURS}.0;
  float width = max(slope / span * ${CONTOURS}.0, 1e-6);
  float contour = 1.0 - smoothstep(0.4, 1.3, abs(fract(steps - 0.5) - 0.5) / width);
  // Level ground has no contours, and neither has a cliff wider than a contour step.
  contour *= step(1e-5, width) * (1.0 - smoothstep(0.5, 1.5, width));
  float shade = 0.02 + 0.2 * height + 0.2 * contour;
  color = vec4(u_inkColor * shade, shade);

  float away = abs(value - u_range.z);
  float line = slope > span * 1e-6 ? 1.0 - smoothstep(0.9, 1.9, away / slope) : 0.35 * step(away, span * 1e-6);
  if (line > 0.0 && slope > span * 1e-6) {
    // At a cliff the number is jumped over, not met. So go where the slope says it is, and look.
    vec2 there = ask_at(gl_FragCoord.xy + uphill * (u_range.z - value) / dot(uphill, uphill));
    line *= there.y * step(abs(there.x - u_range.z), min(0.5 * away, span * 0.01) + span * 1e-5);
  }
  color = mix(color, vec4(u_accentColor, 1.0), line);
}
`;
}

export type ValueMap = {
  /** Maps one component of what a statement gives. The old map stays until the new one is ready. */
  aim(shader: Shader, target: Target, component: number): Promise<void>;
  show(moment: Moment): Reading | null;
  setTheme(theme: FieldTheme): void;
  resize(width: number, height: number, dpr: number): void;
  clear(): void;
  dispose(): void;
};

type Aimed = { cut: Shader; ask: Program; program: WebGLProgram; places: Map<string, WebGLUniformLocation | null> };

/** Null where there is no WebGL2 to draw with. */
export function createMap(canvas: HTMLCanvasElement): ValueMap | null {
  const found = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' });
  if (!found) return null;
  const gl = found; // A name TypeScript can rely on inside the functions below.
  let theme: FieldTheme = { ink: [0, 0, 0], accent: [1, 0.31, 0] };
  let aimed: Aimed | null = null;
  let wanted: Parameters<ValueMap['aim']> | null = null;
  let asked = 0;

  function read({ ask }: Aimed, uniforms: Record<string, number[]>, { particle }: Moment): Reading {
    const age = particle[2];
    const seed = particle[3];
    for (const name in uniforms) ask.set(name, uniforms[name]);
    for (let i = 0; i < PLACES - 1; i++) ask.state.set([((i % SIDE) + 0.5) / SIDE, (Math.floor(i / SIDE) + 0.5) / SIDE, age, seed], i * 4);
    ask.state.set([particle[0], particle[1], age, seed], (PLACES - 1) * 4);
    ask.run(0, PLACES);
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < PLACES; i++) {
      const value = ask.state[i * 4];
      if (!ask.state[i * 4 + 1] || !Number.isFinite(value)) continue;
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    const own = (PLACES - 1) * 4;
    return { range: low <= high ? [low, high] : null, here: ask.state[own + 1] ? ask.state[own] : null };
  }

  const clear = () => {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };

  // A graphics process may restart at any time, and takes everything with it.
  const lost = (event: Event) => {
    event.preventDefault();
    aimed = null;
  };
  const restored = () => void (wanted && map.aim(...wanted));
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);

  const map: ValueMap = {
    async aim(shader, target, component) {
      const mine = ++asked;
      wanted = [shader, target, component];
      const cut = probe(shader, target, component);
      const [ask, program] = await Promise.all([load(cut, PLACES), link(gl, mapShader(cut)).catch((error: unknown) => {
        if (gl.isContextLost()) return null; // It is asked again when the context is back.
        throw error;
      })]);
      if (!program) return;
      if (mine !== asked) return gl.deleteProgram(program);
      if (aimed) gl.deleteProgram(aimed.program);
      const names = [...cut.uniforms.map(uniformName), ...OURS];
      aimed = { cut, ask, program, places: new Map(names.map((name) => [name, gl.getUniformLocation(program, name)])) };
    },

    show(moment) {
      if (!aimed || gl.isContextLost()) return null;
      const { cut, program, places } = aimed;
      const uniforms: Record<string, number[]> = { ...uniformsFor(cut.language, moment.input), [OWN_INDEX]: [moment.index] };
      const reading = read(aimed, uniforms, moment);
      const at = (name: string) => places.get(name) ?? null;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      for (const variable of cut.uniforms) {
        const value = uniforms[variable.name];
        const { scalar, size } = variable.type;
        const kind = scalar === 'f32' ? 'f' : scalar === 'u32' ? 'ui' : 'i';
        gl[`uniform${size as 1 | 2 | 3 | 4}${kind}v`](at(uniformName(variable)), value.slice(0, size));
      }
      const [low, high] = reading.range ?? [0, 1];
      gl.uniform2f(at('u_size'), canvas.width, canvas.height);
      gl.uniform4f(at('u_particle'), moment.particle[0], moment.particle[1], moment.particle[2], moment.particle[3]);
      // A number that is the same everywhere needs no line to say so.
      gl.uniform3f(at('u_range'), low, high, high > low && reading.here !== null ? reading.here : low - (high - low) - 1);
      gl.uniform3f(at('u_inkColor'), ...theme.ink);
      gl.uniform3f(at('u_accentColor'), ...theme.accent);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return reading;
    },

    setTheme(next) {
      theme = next;
    },
    resize(width, height, dpr) {
      const scale = Math.min(dpr, Math.sqrt(PIXELS / Math.max(1, width * height)));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
    },
    clear() {
      asked += 1;
      wanted = null;
      if (aimed) gl.deleteProgram(aimed.program);
      aimed = null;
      clear();
    },
    dispose() {
      map.clear();
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
    },
  };
  return map;
}
