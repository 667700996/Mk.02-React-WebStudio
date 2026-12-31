/**
 * # In accord
 *
 * One start, one visitor and 600 steps, run by every engine this browser has: the field's shader as it
 * is written, on the GPU through each API; the same shader in whole numbers (`exact.ts`), again through
 * each; and the processor. The first two drift from the processor within a few steps, since a GPU
 * rounds in its own way. The others may not differ from it in a single bit, here or on any other
 * device, so their result can be written down in advance. It is `RECORDED`.
 */

/// <reference types="@webgpu/types" />

import { updateVertex } from '../field/shaders.ts';
import { simulate } from '../field/wgsl.ts';
import { mulberry32 } from '../property.ts';
import { bitsOf, cos, sin } from '../shader/elementary.ts';
import { exactly } from '../shader/exact.ts';
import type { Shader } from '../shader/ir.ts';
import { load } from '../shader/wasm.ts';
import { uniformName, writeShader } from '../shader/write.ts';
import { link, pause, PRETENDERS, pretends, TooSlow } from './screen.ts';
import { compareStates, compileField, uniformsFor, type StepInput } from './twin.ts';

export const CROWD = 4096;
export const STEPS = 600;
/** The checksum of all particles after the last step, worked out before any visitor came. */
export const RECORDED = 0xdc62e2b2;

const f32 = Math.fround;
const DT = f32(1 / 60);

/** Everybody starts here. */
export function firstState(): Uint32Array<ArrayBuffer> {
  const random = mulberry32(2026);
  return new Uint32Array(Float32Array.from({ length: CROWD * 4 }, () => random()).buffer);
}

/** The visitor of step `frame`, counted from 1: a pointer that rests for a while, then circles. No browser's own sine is asked. */
export function visitor(frame: number): StepInput {
  const stirred = frame > STEPS / 4 ? 1 : 0;
  const angle = f32(frame / 40);
  return {
    time: f32(123 + f32(frame * DT)), dt: DT, aspect: 1.5, frame, count: CROWD,
    pointer: {
      x: f32(0.5 + f32(0.25 * cos(angle)) * stirred), y: f32(0.5 + f32(0.25 * sin(angle)) * stirred),
      strength: stirred, vx: f32(f32(-0.4 * sin(angle)) * stirred), vy: f32(f32(0.4 * cos(angle)) * stirred),
    },
  };
}

/** 32 bits that change when any bit of the particles does. */
export function checksum(words: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < words.length; i++) {
    sum = Math.imul(sum ^ words[i], 0x9e3779b1);
    sum ^= sum >>> 15;
  }
  return sum >>> 0;
}

export const spell = (sum: number) => sum.toString(16).padStart(8, '0').replace(/^.{4}/, '$& ');

export type Engine = {
  /** Takes these steps, or asks for them to be taken. */
  advance(inputs: readonly StepInput[]): void;
  /** The particles after them. */
  read(): Promise<Uint32Array>;
  dispose(): void;
};

/** The processor, on the shader as it is written: WebAssembly rounds by the book. */
export async function onProcessor(shader: Shader = compileField('glsl')): Promise<Engine> {
  const program = await load(shader, CROWD);
  const words = new Uint32Array(program.state.buffer, program.state.byteOffset, program.state.length);
  words.set(firstState());
  return {
    advance: (inputs) => inputs.forEach((input) => {
      for (const { variable, words } of wordsFor(shader, input)) {
        program.set(variable.name, variable.type.scalar === 'f32' ? Array.from(new Float32Array(new Uint32Array(words).buffer)) : words);
      }
      program.run(0, CROWD);
    }),
    read: async () => words,
    dispose() {},
  };
}

/** The values of a step as the 32-bit words that a shader's uniforms hold. */
function wordsFor(shader: Shader, input: StepInput) {
  const uniforms = uniformsFor(shader.language, input);
  return shader.uniforms.map((variable) => {
    const whole = variable.name.endsWith('frame') || variable.name.endsWith('count');
    return { variable, words: uniforms[variable.name].slice(0, variable.type.size).map((value) => (whole ? value : bitsOf(value))) };
  });
}

const NOTHING = `#version 300 es
precision lowp float;
out vec4 color;
void main() { color = vec4(0.0); }
`;

export async function onWebGL(exact: boolean): Promise<Engine | null> {
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'low-power' });
  if (!gl) return null;
  const dispose = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (exact && pretends(gl)) {
    dispose();
    throw new TooSlow();
  }
  const written = compileField('glsl');
  const shader = exact ? exactly(written) : written;
  const program = await link(gl, NOTHING, exact ? writeShader(shader, 'glsl') : updateVertex, 'v_state').catch((refusal: unknown) => {
    dispose();
    throw refusal;
  });
  gl.useProgram(program);
  const places = shader.uniforms.map((variable) => gl.getUniformLocation(program, uniformName(variable)));

  const buffers = [0, 1].map(() => {
    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, firstState(), gl.DYNAMIC_COPY);
    return buffer;
  });
  const arrays = buffers.map((buffer) => {
    const array = gl.createVertexArray()!;
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    if (exact) gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_INT, 0, 0);
    else gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    return array;
  });
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, gl.createTransformFeedback());
  gl.enable(gl.RASTERIZER_DISCARD);
  let now = 0;

  return {
    advance: (inputs) => inputs.forEach((input) => {
      wordsFor(shader, input).forEach(({ variable: { type: { scalar, size } }, words }, i) => {
        const kind = size as 1 | 2 | 3;
        if (scalar === 'u32') gl[`uniform${kind}uiv`](places[i], new Uint32Array(words));
        else gl[`uniform${kind}fv`](places[i], new Float32Array(new Uint32Array(words).buffer));
      });
      gl.bindVertexArray(arrays[now]);
      now = 1 - now;
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffers[now]);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS, 0, CROWD);
      gl.endTransformFeedback();
    }),
    async read() {
      const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
      gl.flush();
      // Asked for before it is there, a buffer would hold up the page.
      while (!gl.isContextLost() && gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED) await pause(1);
      gl.deleteSync(done);
      if (gl.isContextLost()) throw new Error('The GPU was lost');
      const words = new Uint32Array(CROWD * 4);
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, words);
      return words;
    },
    dispose,
  };
}

export async function onWebGPU(exact: boolean): Promise<Engine | null> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'low-power' }).catch(() => null);
  if (!adapter) return null;
  if (exact && (adapter.info?.isFallbackAdapter || PRETENDERS.test(`${adapter.info?.architecture} ${adapter.info?.description}`))) throw new TooSlow();
  const device = await adapter.requestDevice();
  const written = compileField('wgsl');
  const shader = exact ? exactly(written) : written;
  const code = exact ? writeShader(shader, 'wgsl') : simulate;
  const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } }).catch((error: unknown) => {
    device.destroy();
    throw error;
  });
  const particles = device.createBuffer({ size: CROWD * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
  const uniforms = device.createBuffer({ size: shader.uniformSize, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(particles, 0, firstState());
  const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uniforms } }, { binding: 1, resource: { buffer: particles } }] });

  return {
    advance: (inputs) => inputs.forEach((input) => {
      const block = new Uint32Array(shader.uniformSize / 4);
      for (const { variable, words } of wordsFor(shader, input)) block.set(words, variable.offset / 4);
      device.queue.writeBuffer(uniforms, 0, block);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(CROWD / 256);
      pass.end();
      device.queue.submit([encoder.finish()]);
    }),
    async read() {
      const copy = device.createBuffer({ size: CROWD * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      const encoder = device.createCommandEncoder();
      encoder.copyBufferToBuffer(particles, 0, copy, 0, CROWD * 16);
      device.queue.submit([encoder.finish()]);
      await copy.mapAsync(GPUMapMode.READ);
      const words = new Uint32Array(copy.getMappedRange().slice(0));
      copy.destroy();
      return words;
    },
    dispose: () => device.destroy(),
  };
}

/** Which particles differ, one entry for each: 1 where any of the 128 bits does. */
export function differing(a: ArrayLike<number>, b: ArrayLike<number>): Uint8Array {
  return Uint8Array.from({ length: CROWD }, (_, i) => Number([0, 1, 2, 3].some((k) => a[i * 4 + k] !== b[i * 4 + k])));
}

export type Run = {
  api: 'WebGL2' | 'WebGPU';
  exact: boolean;
  /** `absent`: this browser has no such API. `slow`: see `TooSlow`. */
  state: 'waiting' | 'compiling' | 'running' | 'done' | 'absent' | 'slow' | 'failed';
  sum: number;
  /** Which particles are not where the processor has them, and how far away half of all are at most, on a field as large as `FIELD`. */
  differing: Uint8Array | null;
  apart: number;
};
/** In pixels. */
export const FIELD = { width: 1200, height: 800 };
export type Standing = { step: number; processor: number; runs: Run[] };

/** How long the page may wait for all engines at a time, in ms. */
const SLICE = 40;

/** Runs all of them side by side and tells how they stand, again and again, until `stopped`. */
export async function* sideBySide(stopped: () => boolean, start = { WebGL2: onWebGL, WebGPU: onWebGPU }): AsyncGenerator<Standing> {
  const runs: Run[] = [false, true].flatMap((exact) => (['WebGL2', 'WebGPU'] as const).map((api) => ({ api, exact, state: 'waiting' as const, sum: 0, differing: null, apart: 0 })));
  const engines = new Map<Run, Engine>();
  const processor = await onProcessor();
  let step = 0;
  let sum = 0;
  const standing = (): Standing => ({ step, processor: sum, runs: runs.map((run) => ({ ...run })) });
  try {
    for (const run of runs) {
      run.state = 'compiling';
      yield standing();
      if (stopped()) return;
      try {
        const engine = await start[run.api](run.exact);
        if (engine) engines.set(run, engine);
        run.state = engine ? 'waiting' : 'absent';
      } catch (error) {
        run.state = error instanceof TooSlow ? 'slow' : 'failed';
      }
    }
    let batch = 1; // The first step of all may take a second: some drivers compile only then.
    while (step < STEPS) {
      const inputs = Array.from({ length: Math.min(batch, STEPS - step) }, (_, i) => visitor(step + i + 1));
      const started = performance.now();
      step += inputs.length;
      processor.advance(inputs);
      const own = await processor.read();
      sum = checksum(own);
      await Promise.all(runs.map(async (run) => {
        const engine = engines.get(run);
        if (!engine) return;
        try {
          engine.advance(inputs);
          const words = await engine.read();
          run.sum = checksum(words);
          run.differing = differing(words, own);
          run.apart = compareStates(new Float32Array(words.buffer), new Float32Array(Uint32Array.from(own).buffer), CROWD, FIELD.width, FIELD.height).median;
          run.state = step < STEPS ? 'running' : 'done';
        } catch {
          run.state = 'failed';
          engine.dispose();
          engines.delete(run);
        }
      }));
      yield standing();
      if (stopped()) return;
      batch = Math.max(1, Math.min(10, performance.now() - started > SLICE ? batch >> 1 : batch + 1));
      await pause(0);
    }
  } finally {
    engines.forEach((engine) => engine.dispose());
  }
}
