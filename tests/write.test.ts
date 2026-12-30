import assert from 'node:assert/strict';
import test from 'node:test';
import { updateVertex } from '../src/lib/field/shaders.ts';
import { simulate } from '../src/lib/field/wgsl.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { interpret, type Invocation } from '../src/lib/shader/interpret.ts';
import type { Shader } from '../src/lib/shader/ir.ts';
import { OWN_INDEX, probe, targetOf } from '../src/lib/shader/probe.ts';
import { connect, generate, imports } from '../src/lib/shader/wasm.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { uniformName, writeShader, type Target } from '../src/lib/shader/write.ts';
import { anyCase } from '../src/lib/trace/faults.ts';
import { uniformsFor } from '../src/lib/trace/twin.ts';
import { forAll, gen, mulberry32 } from './support/property.ts';
import { randomShader } from './support/shaders.ts';

const read = (text: string, language: Target) => (language === 'glsl' ? compileGlsl(text) : compileWgsl(text));

const start = (shader: Shader, capacity: number) => connect(shader, capacity, new WebAssembly.Instance(new WebAssembly.Module(generate(shader, capacity)), imports));

/** What a written shader calls the uniforms of the one it was written from. */
function rename(uniforms: Invocation['uniforms'], from: Shader, target: Target): Invocation['uniforms'] {
  return Object.fromEntries(from.uniforms.map((variable) => [`${target === 'wgsl' ? 'given.' : ''}${uniformName(variable)}`, uniforms[variable.name]]));
}

const same = (a: readonly number[], b: readonly number[], message?: string) => {
  assert.equal(a.length, b.length, message);
  // NaN has many bit patterns and the languages leave them open; every other number must be the same one.
  a.forEach((value, i) => assert.ok(Object.is(value, b[i]), `${message ?? 'component'} ${i}: ${value} and ${b[i]}`));
};

const somewhere = (random: () => number) => {
  const f = () => Math.fround(gen.float(-4, 4)(random));
  return { state: [f(), f(), f(), f()], scale: f(), offset: [f(), f(), f()], seed: gen.int(0, 2 ** 32 - 1)(random) };
};
const named = ({ scale, offset, seed }: ReturnType<typeof somewhere>, language: Target): Invocation['uniforms'] =>
  language === 'glsl' ? { u_scale: [scale], u_offset: offset, u_seed: [seed] } : { 'sim.scale': [scale], 'sim.offset': offset, 'sim.seed': [seed] };

test('what is written, read again, computes the same bits, in either language', () => forAll(gen.int(0, 2 ** 31), (seed) => {
  const random = mulberry32(seed);
  const texts = randomShader(random);
  const given = somewhere(random);
  for (const from of ['glsl', 'wgsl'] as const) {
    const shader = read(texts[from], from);
    const uniforms = named(given, from);
    const expected = interpret(shader, { uniforms, state: given.state }).state;
    for (const to of ['glsl', 'wgsl'] as const) {
      const text = writeShader(shader, to);
      same(interpret(read(text, to), { uniforms: rename(uniforms, shader, to), state: given.state }).state, expected, `${from} → ${to}\n${text}\n`);
    }
  }
}, { runs: 60 }));

test('the field itself survives being written in the other language, and back', () => {
  const random = mulberry32(5);
  const [glsl, wgsl] = [compileGlsl(updateVertex), compileWgsl(simulate)];
  const crossed = [[glsl, 'glsl', 'wgsl'], [wgsl, 'wgsl', 'glsl'], [wgsl, 'wgsl', 'wgsl'], [glsl, 'glsl', 'glsl']] as const;
  for (const [shader, from, to] of crossed) {
    const engine = start(read(writeShader(shader, to), to), 1024);
    for (let i = 0; i < 40; i++) {
      const { particle, input, index } = anyCase(random);
      const state = new Float32Array((index + 1) * 4);
      state.set(particle, index * 4);
      const uniforms = uniformsFor(from, i % 4 ? input : { ...input, count: 0 }); // Now and then a field without this particle.
      const named = rename(uniforms, shader, to);
      for (const name in named) engine.set(name, named[name]);
      engine.state.set(particle, index * 4);
      engine.run(index, index + 1);
      same(Array.from(engine.state.subarray(index * 4, index * 4 + 4)), interpret(shader, { uniforms, state, index }).state, `${from} → ${to}`);
    }
  }
});

test('a probe gives the number the trace shows, for every statement of the field', () => {
  const random = mulberry32(11);
  for (const [shader, language] of [[compileGlsl(updateVertex), 'glsl'], [compileWgsl(simulate), 'wgsl']] as const) {
    const { particle, input } = anyCase(random);
    const uniforms = { ...uniformsFor(language, { ...input, count: 1024 }), [OWN_INDEX]: [0] };
    const { trace } = interpret(shader, { uniforms, state: particle });
    if (language === 'wgsl') {
      // Of a buffer larger than the field, the rest is left alone: there the program never gets this far.
      const [, reached] = interpret(probe(shader, targetOf(trace, trace.steps.at(-1)!)), { uniforms: { ...uniformsFor(language, { ...input, count: 0 }), [OWN_INDEX]: [0] }, state: particle }).state;
      assert.equal(reached, 0);
    }
    for (const step of trace.steps) {
      const value = trace.values[step];
      for (let component = 0; component < value.length; component++) {
        const cut = probe(shader, targetOf(trace, step), component);
        const [got, reached] = interpret(cut, { uniforms, state: particle }).state;
        assert.equal(reached, 1);
        assert.ok(Object.is(got, Math.fround(value[component])), `${language} step ${step}: ${got} and ${value[component]}`);
      }
    }
  }
});

test('a probe stands in for one particle, wherever it runs', () => {
  const random = mulberry32(17);
  const shader = compileWgsl(simulate);
  for (let i = 0; i < 6; i++) {
    const { particle, input, index } = anyCase(random);
    const state = new Float32Array((index + 1) * 4);
    state.set([particle[0], particle[1], 2, particle[3]], index * 4); // Of an age to be reborn, with a random number made of its index.
    const uniforms = uniformsFor('wgsl', { ...input, count: 4096 });
    const { trace } = interpret(shader, { uniforms, state, index });
    for (const step of trace.steps.slice(-12)) {
      const cut = start(probe(shader, targetOf(trace, step)), 1028);
      for (const name in uniforms) cut.set(name, uniforms[name]);
      cut.set(OWN_INDEX, [index]);
      cut.state.set(state.subarray(index * 4), 1025 * 4);
      cut.run(1025, 1026);
      assert.ok(Object.is(cut.state[1025 * 4], Math.fround(trace.values[step][0])));
    }
  }
});

test('a call that && or || never makes is not reached by a probe', () => {
  const text = `
struct Sim { scale: f32 }
@group(0) @binding(0) var<uniform> sim: Sim;
@group(0) @binding(1) var<storage, read_write> particles: array<vec4f>;
fn half(x: f32) -> f32 { let y = x * 0.5; return y; }
@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  var s = particles[id.x];
  if (s.x > 0.5 && (s.z > 0.5 || half(s.y) > 0.1)) { s.w = 1.0; }
  particles[id.x] = s;
}`;
  const shader = compileWgsl(text);
  const run = (state: number[]) => interpret(shader, { uniforms: { 'sim.scale': [1] }, state }).trace;
  const trace = run([1, 1, 0, 0]);
  const step = trace.steps.find((event) => text.slice(trace.nodes[event].start).startsWith('let y'))!;
  const cut = probe(shader, targetOf(trace, step));
  const reached = (state: number[]) => interpret(cut, { uniforms: { 'sim.scale': [1], [OWN_INDEX]: [0] }, state }).state.slice(0, 2);
  assert.deepEqual(reached([1, 1, 0, 0]), [0.5, 1]);
  assert.deepEqual(reached([0, 1, 0, 0]), [0, 0]);
  assert.deepEqual(reached([1, 1, 1, 0]), [0, 0]);
});

test('names that the other language keeps for itself are changed on the way', () => {
  const text = `
struct Sim { scale: f32 }
@group(0) @binding(0) var<uniform> sim: Sim;
@group(0) @binding(1) var<storage, read_write> particles: array<vec4f>;
fn sample(a__b: f32) -> f32 { return a__b * sim.scale; }
@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let input = particles[id.x];
  let output = sample(input.x);
  particles[id.x] = vec4f(output, f32(-2147483648i), input.zw);
}`;
  const glsl = writeShader(compileWgsl(text), 'glsl');
  assert.doesNotMatch(writeShader(compileWgsl(text), 'wgsl'), /2147483648/); // No literal can hold it, only its negative.
  assert.doesNotMatch(glsl, /\w__\w|\b(sample|input|output)\b/);
  same(interpret(compileGlsl(glsl), { uniforms: { sim_scale: [2] }, state: [3, 0, 1, 1] }).state, [6, -(2 ** 31), 1, 1]);
});

test('a probe of any program agrees with its trace, on every engine and in both languages', () => forAll(gen.int(0, 2 ** 31), (seed) => {
  const random = mulberry32(seed);
  const shader = compileWgsl(randomShader(random).wgsl);
  const given = somewhere(random);
  const uniforms: Invocation['uniforms'] = { ...named(given, 'wgsl'), [OWN_INDEX]: [0] };
  const { trace } = interpret(shader, { uniforms, state: given.state });
  const step = trace.steps[Math.floor(random() * trace.steps.length)];
  if (!trace.values[step].length) return;
  const component = Math.floor(random() * trace.values[step].length);
  const cut = probe(shader, targetOf(trace, step), component);
  const expected = [Math.fround(trace.values[step][component]), 1, 0, 0];
  same(interpret(cut, { uniforms, state: given.state }).state, expected, 'interpreted');
  for (const to of ['glsl', 'wgsl'] as const) {
    same(interpret(read(writeShader(cut, to), to), { uniforms: rename(uniforms, cut, to), state: given.state }).state, expected, `written in ${to}`);
  }
  const program = start(cut, 4);
  for (const name in uniforms) program.set(name, uniforms[name]);
  program.state.set(given.state);
  program.run(0, 1);
  same(Array.from(program.state.subarray(0, 4)), expected, 'compiled');

  // Elsewhere it either gives what a trace gives there, or says that the statement was passed by.
  const other = somewhere(random);
  const there = { ...named(other, 'wgsl'), [OWN_INDEX]: [0] };
  const [value, reached] = interpret(cut, { uniforms: there, state: other.state }).state;
  const again = interpret(shader, { uniforms: there, state: other.state }).trace;
  const { path, statement } = targetOf(trace, step);
  const met = again.steps.find((event) => {
    const target = targetOf(again, event);
    return target.statement === statement && target.path.length === path.length && target.path.every((call, i) => call === path[i]);
  });
  assert.equal(reached, met === undefined ? 0 : 1);
  if (met !== undefined) assert.ok(Object.is(value, Math.fround(again.values[met][component])));
}, { runs: 60 }));
