/**
 * # Folds
 *
 * Two particles a hair apart mostly stay together. Along some lines they do not: there the flow
 * takes one to the left and the other to the right, and seconds later they have nothing to do with
 * each other. These lines are the skeleton of the flow. No particle shows them; all obey them.
 *
 * They are found by calculus. The compiler writes the derivative of the simulation (see
 * `derive.ts`), and the GPU runs both for every pixel: a particle that starts there, and how a
 * small step to its side grows on the way. By the chain rule that is one product per step:
 *
 *     J ← ∂step/∂p · J
 *
 * The most that J stretches any direction is its larger singular value. Its logarithm, drawn as
 * shade, is known in fluid dynamics as the finite-time Lyapunov exponent.
 */

import type { FieldTheme } from '../field/protocol.ts';
import { updateVertex } from '../field/shaders.ts';
import { carry, derive, without } from '../shader/derive.ts';
import { compileGlsl } from '../shader/glsl.ts';
import type { Shader } from '../shader/ir.ts';
import { uniformName, writeFunctions, writeShader } from '../shader/write.ts';
import { link, pause, uniformsOf } from './screen.ts';
import type { StepInput } from './twin.ts';

/** One step here covers three frames: fine enough for a flow this slow, and a third of the work. */
export const STEP = 0.05;
/** Pixels of the picture. Each runs the simulation and its derivative for every step ahead. */
const PIXELS = 260_000;
/** Steps in one go, at most. The GPU is given no more until it has done these, and fewer if they take it too long, ms. */
const BATCH = 8;
const PATIENCE = 30;
/** Side of the coarse picture that is read back for the figures. */
const COARSE = 48;
const FADE = 400;

/** The simulation of a particle that is never reborn: it would jump, and a jump has no slope. */
export const endless = (shader: Shader = compileGlsl(updateVertex)) => without(shader, 'random2');

/** The derivative as the compiler writes it, to be read. */
export const writtenDerivative = (language: 'glsl' | 'wgsl', shader?: Shader) => writeShader(derive(endless(shader)), language);

/** Follows every pixel's particle, and two short ways from it, through a batch of steps. */
export function flowShader(shader?: Shader): string {
  const { entry, uniforms } = carry(endless(shader));
  const names: Record<string, string> = { u_time: 'now', u_pointer: 'pointer', u_pointerVelocity: 'wake' };
  const uniform = (variable: (typeof uniforms)[number]) => names[variable.name] ?? uniformName(variable);
  const functions = writeFunctions({ ...entry, name: 'advance' }, 'glsl', {
    particle: 'particle', index: '0', result: 'particle',
    avoid: ['particle', 'now', 'pointer', 'wake', 'one', 'other', 'u_from', 'u_steps', 'u_first', 'u_size', 'u_one', 'u_other', ...uniforms.map(({ name }) => name)],
  }, uniform);
  return `#version 300 es
precision highp float;
precision highp int;

uniform float u_from, u_dt, u_aspect;
uniform vec3 u_pointer;
uniform vec2 u_pointerVelocity;
uniform uint u_frame;
uniform int u_first, u_steps;
uniform vec2 u_size;
uniform highp sampler2D u_one;
uniform highp sampler2D u_other;
// Where the particle is by now, and what has become of a way to its right, and of a way up.
layout(location = 0) out vec4 one;
layout(location = 1) out vec4 other;

float now;
vec3 pointer;
vec2 wake;
vec4 particle;

${functions}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  one = u_first == 0 ? vec4(gl_FragCoord.xy / u_size, 1.0, 0.0) : texelFetch(u_one, at, 0);
  other = u_first == 0 ? vec4(gl_FragCoord.xy / u_size, 0.0, 1.0) : texelFetch(u_other, at, 0);
  for (int i = 0; i < u_steps; i++) {
    float later = float(u_first + i + 1) * u_dt;
    now = u_from + later;
    // Nobody touches the field meanwhile: what is left of the pointer dies away (see easePointer).
    pointer = vec3(u_pointer.xy, u_pointer.z * exp(-4.0 * later));
    wake = u_pointerVelocity * exp(-3.0 * later);
    particle = one;
    advance();
    one = particle;
    particle = other;
    advance();
    other = particle;
  }
}
`;
}

/** The logarithm of the largest stretch, in a space where the flow is round. */
const EXPONENT = `
float exponent(highp sampler2D one, highp sampler2D other, ivec2 at) {
  vec4 j = vec4(texelFetch(one, at, 0).zw, texelFetch(other, at, 0).zw) * vec4(1.0, 1.0 / u_aspect, u_aspect, 1.0);
  float p = dot(j.xy, j.xy), q = dot(j.xy, j.zw), r = dot(j.zw, j.zw);
  return 0.5 * log((p + r) * 0.5 + length(vec2((p - r) * 0.5, q)));
}`;

const drawShader = `#version 300 es
precision highp float;
uniform highp sampler2D u_oldOne;
uniform highp sampler2D u_oldOther;
uniform highp sampler2D u_one;
uniform highp sampler2D u_other;
uniform vec2 u_scale;   // The exponent drawn darkest, in each picture.
uniform float u_mix, u_aspect;
uniform vec2 u_size;
uniform vec3 u_inkColor;
out vec4 color;
${EXPONENT}
float shade(highp sampler2D one, highp sampler2D other, float scale) {
  // Between texels: float textures are not filtered everywhere, and the exponent is smoother than J.
  vec2 at = gl_FragCoord.xy / u_size * vec2(textureSize(one, 0)) - 0.5;
  ivec2 base = ivec2(floor(at));
  vec2 part = fract(at);
  ivec2 last = textureSize(one, 0) - 1;
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 corner = ivec2(i & 1, i >> 1);
    vec2 weight = mix(1.0 - part, part, vec2(corner));
    float found = exponent(one, other, clamp(base + corner, ivec2(0), last));
    if (!isnan(found) && !isinf(found)) sum += weight.x * weight.y * found;
  }
  return pow(clamp(sum / scale, 0.0, 1.0), 1.7);
}
void main() {
  float ink = mix(shade(u_oldOne, u_oldOther, u_scale.x), shade(u_one, u_other, u_scale.y), u_mix) * 0.85;
  color = vec4(u_inkColor * ink, ink);
}
`;

/** Picks out single pixels for the figures. */
export const coarseShader = `#version 300 es
precision highp float;
uniform highp sampler2D u_one;
uniform highp sampler2D u_other;
uniform float u_aspect;
out vec4 color;
${EXPONENT}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy / ${COARSE}.0 * vec2(textureSize(u_one, 0)));
  color = vec4(exponent(u_one, u_other, at), 0.0, 0.0, 1.0);
}
`;

export type FoldsReading = {
  /** Seconds ahead that the picture shows by now. */
  seconds: number;
  /** How many times farther apart two neighbours end up: in the middle of the field's range, and where it tears most. */
  usual: number;
  most: number;
  /** A place that tears more than almost all others. */
  torn: { x: number; y: number };
};

export type Folds = {
  /** Begins a new picture from this moment, unless one is being made. Draws what there is. */
  show(input: StepInput): void;
  /** The flow whose folds are wanted, from its GLSL. */
  setFlow(shader: Shader): Promise<void>;
  setHorizon(seconds: number): void;
  setTheme(theme: FieldTheme): void;
  resize(width: number, height: number, dpr: number): void;
  clear(): void;
  dispose(): void;
};

type Picture = { one: WebGLTexture; other: WebGLTexture; frame: WebGLFramebuffer; scale: number };

/** Null without WebGL2, or where it cannot draw into floating-point textures. */
export async function createFolds(canvas: HTMLCanvasElement, onReading: (reading: FoldsReading) => void): Promise<Folds | null> {
  const found = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' });
  if (!found?.getExtension('EXT_color_buffer_float')) return null;
  const gl = found;
  const sources = [flowShader(), drawShader, coarseShader];

  let programs: { program: WebGLProgram; at: ReturnType<typeof uniformsOf> }[] = [];
  let size = [0, 0];
  let pictures: Picture[] = [];
  let small: Picture | null = null;
  let shown: Picture | null = null;
  let previous: Picture | null = null;
  let changed = 0;
  let theme: FieldTheme = { ink: [0, 0, 0], accent: [1, 0.31, 0] };
  let horizon = 8;
  let latest: StepInput | null = null;
  let working = false;
  let disposed = false;
  /** Goes up whenever what is being made is no longer wanted. */
  let round = 0;
  let animation = 0;
  let batch = BATCH;

  const texture = (width: number, height: number) => {
    const made = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return made;
  };
  /** A place to draw. `outputs`: how many of its two textures the shader fills. */
  function picture(width: number, height: number, outputs = 2): Picture {
    const [one, other] = [texture(width, height), texture(width, height)];
    const frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    [one, other].forEach((each, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, each, 0));
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1].slice(0, outputs));
    return { one, other, frame, scale: 1 };
  }
  function erase() {
    for (const { one, other, frame } of pictures) {
      gl.deleteTexture(one);
      gl.deleteTexture(other);
      gl.deleteFramebuffer(frame);
    }
    pictures = [];
  }
  const bind = (unit: number, each: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, each);
  };

  /** Everything that lives on the GPU, made anew: at first, and after it was lost. */
  async function build() {
    gl.getExtension('EXT_color_buffer_float');
    programs = (await Promise.all(sources.map((source) => link(gl, source)))).map((program) => ({ program, at: uniformsOf(gl, program) }));
    small = picture(COARSE, COARSE, 1);
    pictures = [];
  }
  const lost = (event: Event) => {
    event.preventDefault();
    round += 1;
    working = false;
    shown = previous = small = null;
    pictures = [];
  };
  const restored = () => void (disposed || build().then(allocate).catch(() => {}));
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);

  /** Waits until the GPU has done all it was given, without holding up the page. */
  async function done() {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return;
    gl.flush();
    while (!gl.isContextLost() && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) await pause(4);
    gl.deleteSync(fence);
  }

  function advance(from: Picture, to: Picture, input: StepInput, first: number, steps: number) {
    const { program, at } = programs[0];
    gl.useProgram(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.viewport(0, 0, size[0], size[1]);
    bind(0, from.one);
    bind(1, from.other);
    gl.uniform1i(at('u_one'), 0);
    gl.uniform1i(at('u_other'), 1);
    gl.uniform1f(at('u_from'), input.time);
    gl.uniform1f(at('u_dt'), STEP);
    gl.uniform1f(at('u_aspect'), input.aspect);
    gl.uniform3f(at('u_pointer'), input.pointer.x, input.pointer.y, input.pointer.strength);
    gl.uniform2f(at('u_pointerVelocity'), input.pointer.vx, input.pointer.vy);
    gl.uniform1i(at('u_steps'), steps);
    gl.uniform1i(at('u_first'), first);
    gl.uniform2f(at('u_size'), size[0], size[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Reads a few figures back from the picture, and with them how dark to draw it. */
  async function measure(picture: Picture, input: StepInput, seconds: number, mine: number): Promise<FoldsReading | null> {
    const { program, at } = programs[2];
    gl.useProgram(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, small!.frame);
    gl.viewport(0, 0, COARSE, COARSE);
    bind(0, picture.one);
    bind(1, picture.other);
    gl.uniform1i(at('u_one'), 0);
    gl.uniform1i(at('u_other'), 1);
    gl.uniform1f(at('u_aspect'), input.aspect);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const box = gl.createBuffer()!;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, box);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, COARSE * COARSE * 16, gl.STREAM_READ);
    gl.readPixels(0, 0, COARSE, COARSE, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    await done();
    if (gl.isContextLost()) return null;
    const values = new Float32Array(COARSE * COARSE * 4);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, box);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, values);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(box);
    if (mine !== round) return null;
    // Where the flow has no value there is no stretch either.
    const order = Array.from({ length: COARSE * COARSE }, (_, i) => i).filter((i) => Number.isFinite(values[i * 4])).sort((a, b) => values[a * 4] - values[b * 4]);
    const rank = (share: number) => order[Math.floor(share * (order.length - 1))];
    picture.scale = Math.max(1e-3, values[rank(0.99) * 4] ?? 0);
    // Not at the very edge, where a ring would be cut off.
    const inside = order.filter((i) => Math.min(i % COARSE, COARSE - 1 - (i % COARSE), Math.floor(i / COARSE), COARSE - 1 - Math.floor(i / COARSE)) > COARSE / 8);
    const torn = inside[Math.floor((0.97 + 0.03 * Math.random()) * (inside.length - 1))] ?? COARSE * COARSE * 0.5;
    return {
      seconds,
      usual: Math.exp(values[rank(0.5) * 4]),
      most: Math.exp(values[rank(1) * 4]),
      torn: { x: ((torn % COARSE) + 0.5) / COARSE, y: (Math.floor(torn / COARSE) + 0.5) / COARSE },
    };
  }

  function paint() {
    if (!shown || !latest || gl.isContextLost()) return;
    const share = Math.min(1, (performance.now() - changed) / FADE);
    const old = previous ?? shown;
    const { program, at } = programs[1];
    gl.useProgram(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    [old.one, old.other, shown.one, shown.other].forEach((each, unit) => bind(unit, each));
    ['u_oldOne', 'u_oldOther', 'u_one', 'u_other'].forEach((name, unit) => gl.uniform1i(at(name), unit));
    gl.uniform2f(at('u_scale'), old.scale, shown.scale);
    gl.uniform1f(at('u_mix'), share);
    gl.uniform1f(at('u_aspect'), latest.aspect);
    gl.uniform2f(at('u_size'), canvas.width, canvas.height);
    gl.uniform3f(at('u_inkColor'), ...theme.ink);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    cancelAnimationFrame(animation);
    if (share < 1) animation = requestAnimationFrame(paint);
  }

  /** Makes one picture. The first grows before the reader's eyes; later ones replace it when they are done. */
  async function make(input: StepInput) {
    const mine = round;
    const steps = Math.round(horizon / STEP);
    working = true;
    const growing = !shown;
    let [from, to] = pictures.filter((picture) => picture !== shown && picture !== previous);
    try {
      for (let step = 0, count = 0; step < steps; step += count) {
        count = Math.min(batch, steps - step);
        const start = performance.now();
        advance(from, to, input, step, count);
        [from, to] = [to, from];
        await done();
        if (mine !== round || gl.isContextLost()) return;
        const took = performance.now() - start;
        batch = took > PATIENCE ? Math.max(1, batch >> 1) : took < PATIENCE / 3 ? Math.min(BATCH, batch * 2) : batch;
        const last = step + count >= steps;
        if (!last && !growing) continue;
        const reading = await measure(from, input, (step + count) * STEP, mine);
        if (!reading) return;
        onReading(reading);
        if (last) {
          previous = growing ? null : shown;
          changed = performance.now();
        }
        shown = from;
        paint();
        // While it grows, the picture on show is also the one the next steps start from.
      }
    } finally {
      if (mine === round) working = false;
    }
  }

  function restart() {
    round += 1;
    working = false;
    shown = previous = null;
    if (latest && pictures.length) void make(latest);
  }

  /** Two pictures to work with, and two to fade between. */
  function allocate() {
    erase();
    if (size[0] && !gl.isContextLost()) pictures = Array.from({ length: 4 }, () => picture(size[0], size[1]));
    restart();
  }

  const folds: Folds = {
    show(input) {
      const moved = latest?.time !== input.time || latest.aspect !== input.aspect;
      latest = input;
      if (!working && pictures.length && (moved || !shown)) void make(input);
      paint();
    },
    async setFlow(shader) {
      const source = flowShader(shader);
      if (source === sources[0]) return;
      sources[0] = source;
      round += 1; // What is being made is of the old flow. So is what is on show, but better that than nothing.
      working = true;
      const program = await link(gl, source).catch(() => null);
      if (sources[0] !== source) return gl.deleteProgram(program); // Another is wanted by now, or was before.
      if (disposed || gl.isContextLost()) return;
      if (!program) {
        folds.clear(); // Better no picture than one of another flow.
        working = true;
        return;
      }
      gl.deleteProgram(programs[0].program);
      programs[0] = { program, at: uniformsOf(gl, program) };
      restart();
    },
    setHorizon(seconds) {
      horizon = seconds;
      restart();
    },
    setTheme(next) {
      theme = next;
      paint();
    },
    resize(width, height, dpr) {
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      const scale = Math.min(dpr, Math.sqrt(PIXELS / Math.max(1, width * height)));
      size = [width, height].map((side) => Math.max(1, Math.round(side * scale)));
      latest &&= { ...latest, aspect: width / Math.max(1, height) };
      allocate();
    },
    clear() {
      round += 1;
      working = false;
      shown = previous = latest = null;
      cancelAnimationFrame(animation);
      erase();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    dispose() {
      disposed = true;
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      folds.clear();
      for (const { program } of programs) gl.deleteProgram(program);
      if (small) pictures = [small];
      erase();
    },
  };
  await build();
  return folds;
}
