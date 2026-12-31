import assert from 'node:assert/strict';
import test from 'node:test';
import { updateVertex } from '../src/lib/field/shaders.ts';
import { simulate } from '../src/lib/field/wgsl.ts';
import { ALONG, derive, without } from '../src/lib/shader/derive.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { createGraph, type Graph } from '../src/lib/shader/graph.ts';
import { interpret } from '../src/lib/shader/interpret.ts';
import type { Shader } from '../src/lib/shader/ir.ts';
import { meaning, STATE, type InputName } from '../src/lib/shader/symbolic.ts';
import { connect, generate, imports } from '../src/lib/shader/wasm.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { uniformName, writeShader } from '../src/lib/shader/write.ts';
import { anyCase } from '../src/lib/trace/faults.ts';
import { inputNames, inputsOf } from '../src/lib/trace/prove.ts';
import { uniformsFor } from '../src/lib/trace/twin.ts';
import { forAll, gen, mulberry32 } from './support/property.ts';
import { randomShader } from './support/shaders.ts';

/** What is level between its jumps. */
const JUMPS = new Set(['floor', '<', '<=', '==']);

const DIRECTION = ['to x', 'to y', 'to age', 'to seed'];

/** Runs a graph in double precision: rounding would drown a small difference. */
function precisely({ nodes }: Pick<Graph, 'nodes'>, inputs: Record<string, number>): number[] {
  const values: number[] = [];
  for (const { op, args, value, name } of nodes) {
    const [a, b, c] = args.map((arg) => values[arg]);
    const all = args.map((arg) => values[arg]);
    const rules: Record<string, () => number> = {
      const: () => value, input: () => inputs[name], negate: () => -a, not: () => (a ? 0 : 1), and: () => Number(all.every(Boolean)), or: () => Number(all.some(Boolean)),
      select: () => (a ? b : c), floor: () => Math.floor(a), abs: () => Math.abs(a), exp: () => Math.exp(a), sin: () => Math.sin(a), cos: () => Math.cos(a), sqrt: () => Math.sqrt(a), min: () => Math.min(a, b), max: () => Math.max(a, b), convert: () => a,
      '+': () => a + b, '*': () => a * b, '/': () => a / b, '<': () => Number(a < b), '<=': () => Number(a <= b), '==': () => Number(a === b),
      '&': () => (a & b) >>> 0, '|': () => (a | b) >>> 0, '^': () => (a ^ b) >>> 0, '<<': () => (a << b) >>> 0, '>>': () => a >>> b,
    };
    values.push(rules[op]());
  }
  return values;
}

/**
 * The derivative along a direction, by the rule and by moving a little both ways. Null where there is
 * a jump on the way, or a corner, and where the measurement is too coarse to say: a difference is only
 * as fine as the last bit of the largest number that was rounded on the way to it.
 */
function compare(shader: Shader, nameOf: InputName, inputs: Record<string, number>, direction: number[]) {
  const graph = createGraph();
  const { roots } = meaning(shader, graph, nameOf);
  /** The nodes that a result came by: of a choice, only the side that was taken. */
  const wayTo = (root: number, values: number[]) => {
    const way = new Set([root]);
    for (const i of way) {
      const { op, args } = graph.nodes[i];
      for (const arg of op === 'select' ? [args[0], args[values[args[0]] ? 1 : 2]] : args) way.add(arg);
    }
    return [...way];
  };
  const { roots: slopes } = meaning(derive(shader), graph, (variable, k) => (variable.name === ALONG ? DIRECTION[k] : nameOf(variable, k)));
  const at = (step: number) => {
    const values = precisely(graph, { ...inputs, ...Object.fromEntries(STATE.map((name, k) => [name, inputs[name] + direction[k] * step])), ...Object.fromEntries(DIRECTION.map((name, k) => [name, direction[k]])) });
    const ways = roots.map((root) => wayTo(root, values));
    // Whole numbers are exact in a double, as those in the hash of the noise.
    const largest = ways.map((way) => way.reduce((most, i) => (Number.isSafeInteger(values[i]) ? most : Math.max(most, Math.abs(values[i]))), 0));
    return { result: roots.map((root) => values[root]), slope: slopes.map((root) => values[root]), largest, jumps: ways.map((way) => way.flatMap((i) => (JUMPS.has(graph.nodes[i].op) ? [values[i]] : [])).join()) };
  };
  const { slope, largest } = at(0);
  const around = (step: number) => {
    const [ahead, back] = [at(step), at(-step)];
    return ahead.result.map((value, k) => (ahead.jumps[k] === back.jumps[k] ? (value - back.result[k]) / (2 * step) : NaN));
  };
  const [near, nearer] = [around(1e-5), around(5e-6)];
  return slope.map((value, k) => {
    const smooth = Number.isFinite(value) && Math.abs(near[k] - nearer[k]) <= 1e-6 * (1 + Math.abs(nearer[k]));
    const fine = (largest[k] * Number.EPSILON) / 5e-6 <= 1e-4 * (1 + Math.abs(value));
    return smooth && fine ? { value, measured: nearer[k] } : null;
  });
}

test('the derivative of the field is the slope of the field', () => {
  const random = mulberry32(31);
  let judged = 0;
  for (const shader of [compileGlsl(updateVertex), compileWgsl(simulate)]) {
    for (let i = 0; i < 25; i++) {
      const { particle, input, index } = anyCase(random);
      const direction = [random() - 0.5, random() - 0.5, 0, 0];
      for (const each of compare(shader, inputNames(shader.language), inputsOf({ ...input, time: input.time % 1000 }, particle, index), direction)) {
        if (!each) continue;
        judged += 1;
        assert.ok(Math.abs(each.value - each.measured) < 1e-5 * (1 + Math.abs(each.value)), `${each.value} and ${each.measured}`);
      }
    }
  }
  assert.ok(judged > 150, `only ${judged} places were smooth`);
});

test('so is the derivative of any program, wherever it has one', () => {
  let judged = 0;
  forAll(gen.int(0, 2 ** 31), (seed) => {
    const random = mulberry32(seed);
    const shader = compileGlsl(randomShader(random).glsl);
    const f = () => gen.float(-4, 4)(random);
    const inputs = { index: 0, x: f(), y: f(), age: f(), seed: f(), 'u_scale 0': f(), 'u_offset 0': f(), 'u_offset 1': f(), 'u_offset 2': f(), 'u_seed 0': gen.int(0, 2 ** 32 - 1)(random) };
    for (const each of compare(shader, ({ name }, k) => `${name} ${k}`, inputs, [f(), f(), f(), f()])) {
      if (!each || Math.abs(each.value) > 1e6) continue;
      judged += 1;
      assert.ok(Math.abs(each.value - each.measured) < 1e-3 * (1 + Math.abs(each.value)), `${each.value} and ${each.measured}`);
    }
  }, { runs: 80 });
  assert.ok(judged > 60, `only ${judged} places were smooth`);
});

test('a derivative is a shader like any other: it runs, compiles and is written out', () => {
  const random = mulberry32(8);
  for (const [shader, language] of [[compileGlsl(updateVertex), 'glsl'], [compileWgsl(simulate), 'wgsl']] as const) {
    const slope = derive(without(shader, 'random2'));
    const program = connect(slope, 4, new WebAssembly.Instance(new WebAssembly.Module(generate(slope, 4)), imports));
    const again = compileWgsl(writeShader(slope, 'wgsl'));
    for (let i = 0; i < 5; i++) {
      const { particle, input } = anyCase(random);
      const uniforms: Record<string, number[]> = { ...uniformsFor(language, { ...input, count: 1024 }), [ALONG]: [1, 0, 0, 0] };
      const { state } = interpret(slope, { uniforms, state: particle });
      for (const name in uniforms) program.set(name, uniforms[name]);
      program.state.set(particle);
      program.run(0, 1);
      assert.deepEqual(Array.from(program.state.subarray(0, 4)), state);
      const named = Object.fromEntries(slope.uniforms.map((variable) => [`given.${uniformName(variable)}`, uniforms[variable.name]]));
      assert.deepEqual(interpret(again, { uniforms: named, state: particle }).state, state);
    }
  }
});

test('the flow neither bunches nor thins: a step keeps the area of whatever it moves', () => {
  const slope = derive(without(compileGlsl(updateVertex), 'random2'));
  const random = mulberry32(12);
  for (let i = 0; i < 50; i++) {
    const { particle, input } = anyCase(random);
    const uniforms = uniformsFor('glsl', { ...input, time: input.time % 1000, dt: 1 / 60, pointer: { ...input.pointer, strength: 0 } });
    const [[a, c], [b, d]] = [[1, 0, 0, 0], [0, 1, 0, 0]].map((direction) => interpret(slope, { uniforms: { ...uniforms, [ALONG]: direction }, state: particle }).state);
    assert.ok(Math.abs(a * d - b * c - 1) < 2e-3, String(a * d - b * c));
  }
});
