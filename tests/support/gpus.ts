/**
 * WebGL2 and WebGPU as far as `accord.ts` uses them, run by the site's own compiler. They are as
 * strict as the real ones about what a driver would refuse: types that do not match, outputs of
 * whole numbers without `flat`, buffers that are read and written at once.
 */
import assert from 'node:assert/strict';
import { compileGlsl } from '../../src/lib/shader/glsl.ts';
import type { Shader } from '../../src/lib/shader/ir.ts';
import { connect, generate, imports, type Program } from '../../src/lib/shader/wasm.ts';
import { compileWgsl } from '../../src/lib/shader/wgsl.ts';

const start = (shader: Shader, capacity: number) => connect(shader, capacity, new WebAssembly.Instance(new WebAssembly.Module(generate(shader, capacity)), imports));

/** Runs the first particles of a buffer and gives their new state. Floats it rounds in its own way, as a GPU may. */
function run(program: Program, data: ArrayBuffer, count: number, floats: boolean): ArrayBuffer {
  new Uint8Array(program.state.buffer, program.state.byteOffset).set(new Uint8Array(data));
  program.run(0, count);
  const next = data.slice(0);
  new Uint8Array(next).set(new Uint8Array(program.state.buffer, program.state.byteOffset, count * 16));
  if (floats) new Uint32Array(next)[0] ^= 1;
  return next;
}

type Buffer = { data: ArrayBuffer };

export function fakeWebGL(capacity: number, renderer = 'A GPU') {
  const seen = { made: 0, lost: 0 };
  function context() {
    seen.made += 1;
    let lost = false;
    let vertex = '';
    let shader: Shader | null = null;
    let program: Program | null = null;
    let bound: Buffer | null = null;
    let array: { from?: Buffer; whole?: boolean } = {};
    let into: Buffer | null = null;
    const scalarOf = (name: string) => shader!.uniforms.find((uniform) => uniform.name === name)!.type;
    const uniform = (size: number, whole: boolean) => (name: string | null, values: ArrayLike<number>) => {
      assert.ok(name !== null, 'a uniform that is not there');
      assert.deepEqual([scalarOf(name).size, scalarOf(name).scalar === 'u32'], [size, whole], name);
      program!.set(name, Array.from(values));
    };
    const gl: Record<string, unknown> = {
      VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, ARRAY_BUFFER: 3, TRANSFORM_FEEDBACK_BUFFER: 4, LINK_STATUS: 5, RENDERER: 6, UNSIGNED_INT: 7, FLOAT: 8, TIMEOUT_EXPIRED: 9,
      getExtension: (name: string) => (name === 'WEBGL_lose_context' ? { loseContext: () => { if (!lost) seen.lost += 1; lost = true; } } : null),
      getParameter: () => renderer,
      isContextLost: () => lost,
      createShader: (kind: number) => ({ kind }),
      shaderSource: ({ kind }: { kind: number }, text: string) => void (kind === 1 && (vertex = text)),
      linkProgram() {
        assert.doesNotMatch(vertex, /^(?!flat ).*\bout uvec/m, 'whole numbers must be flat');
        shader = compileGlsl(vertex);
        program = start(shader, capacity);
      },
      getProgramParameter: () => true,
      getUniformLocation: (_: unknown, name: string) => (shader!.uniforms.some((each) => each.name === name) ? name : null),
      createBuffer: () => ({ data: new ArrayBuffer(0) }),
      bindBuffer: (target: number, buffer: Buffer | null) => void (target === 3 && (bound = buffer)),
      bufferData: (_: number, data: Uint32Array) => void (bound!.data = data.slice().buffer as ArrayBuffer),
      createVertexArray: () => ({}),
      bindVertexArray: (next: typeof array) => void (array = next),
      vertexAttribPointer: () => Object.assign(array, { from: bound, whole: false }),
      vertexAttribIPointer: () => Object.assign(array, { from: bound, whole: true }),
      bindBufferBase: (_: number, __: number, buffer: Buffer) => void (into = buffer),
      drawArrays(_: number, first: number, count: number) {
        const { type } = shader!.interface.find(({ space }) => space === 'input')!;
        assert.equal(array.whole, type.scalar === 'u32', 'the attribute is not of the shader’s type');
        assert.notEqual(array.from, into, 'a buffer is read and written at once');
        assert.equal(first, 0);
        into!.data = run(program!, array.from!.data, count, !array.whole);
      },
      getBufferSubData: (_: number, __: number, words: Uint32Array) => words.set(new Uint32Array(into!.data)),
      fenceSync: () => ({}),
      clientWaitSync: () => 0,
    };
    for (const size of [1, 2, 3]) {
      gl[`uniform${size}fv`] = uniform(size, false);
      gl[`uniform${size}uiv`] = uniform(size, true);
    }
    const nothing = () => {};
    return new Proxy(gl, { get: (target, name: string) => target[name] ?? (/^[A-Z_]+$/.test(name) ? -1 : nothing) });
  }
  return { seen, document: { createElement: () => ({ getContext: context }) } as unknown as Document };
}

export function fakeWebGPU(capacity: number, info?: object) {
  const seen = { made: 0, destroyed: 0 };
  const device = () => {
    seen.made += 1;
    type Group = { entries: Array<{ resource: { buffer: Buffer } }> };
    let program: Program;
    let shader: Shader;
    return {
      createShaderModule: ({ code }: { code: string }) => (shader = compileWgsl(code)),
      createComputePipelineAsync: async () => ((program = start(shader, capacity)), { getBindGroupLayout: () => ({}) }),
      createBuffer: ({ size }: { size: number }) => {
        const buffer = { data: new ArrayBuffer(size), mapAsync: async () => {}, getMappedRange: () => buffer.data, destroy() {} };
        return buffer;
      },
      createBindGroup: (group: Group) => group,
      createCommandEncoder() {
        const work: Array<() => void> = [];
        let group: Group;
        return {
          beginComputePass: () => ({
            setPipeline() {},
            setBindGroup: (_: number, next: Group) => void (group = next),
            dispatchWorkgroups: (groups: number) => work.push(() => {
              const [uniforms, particles] = group.entries.map(({ resource }) => resource.buffer);
              for (const { name, type, offset } of shader.uniforms) {
                program.set(name, Array.from(new (type.scalar === 'f32' ? Float32Array : Uint32Array)(uniforms.data, offset, type.size)));
              }
              particles.data = run(program, particles.data, groups * 256, shader.resources[0].type.scalar === 'f32');
            }),
            end() {},
          }),
          copyBufferToBuffer: (from: Buffer, _: number, to: Buffer) => work.push(() => void (to.data = from.data.slice(0))),
          finish: () => work,
        };
      },
      queue: {
        writeBuffer: (buffer: Buffer, _: number, data: Uint32Array) => new Uint8Array(buffer.data).set(new Uint8Array(data.buffer)),
        submit: (all: Array<Array<() => void>>) => all.flat().forEach((each) => each()),
      },
      destroy: () => void (seen.destroyed += 1),
    };
  };
  return { seen, gpu: { requestAdapter: async () => ({ info, requestDevice: async () => device() }) } as unknown as GPU };
}

/** Puts things in the global scope for as long as something runs. */
export async function within(globals: { document?: Document; gpu?: GPU }, during: () => Promise<void>) {
  const before = globalThis.document;
  Object.assign(globalThis, { document: globals.document, GPUBufferUsage: {}, GPUMapMode: {} });
  Object.defineProperty(navigator, 'gpu', { value: globals.gpu, configurable: true });
  try {
    await during();
  } finally {
    globalThis.document = before;
    Reflect.deleteProperty(navigator, 'gpu');
  }
}
