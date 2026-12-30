import assert from 'node:assert/strict';
import test from 'node:test';
import { updateVertex } from '../src/lib/field/shaders.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { createGraph, evaluate } from '../src/lib/shader/graph.ts';
import { interpret, type Invocation } from '../src/lib/shader/interpret.ts';
import { meaning, STATE, type InputName } from '../src/lib/shader/symbolic.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { anyCase, faultsOf, isSameNumber, simulation, startHunt, withFault } from '../src/lib/trace/faults.ts';
import { layOut } from '../src/lib/trace/layout.ts';
import { behind, inputsOf, interfaceOf, prove } from '../src/lib/trace/prove.ts';
import { rearrangements } from '../src/lib/trace/rearrange.ts';
import { uniformsFor } from '../src/lib/trace/twin.ts';
import { forAll, gen, mulberry32 } from './support/property.ts';
import { randomShader } from './support/shaders.ts';

const wgsl = compileWgsl(simulation);

test('the two simulations are proved to be the same', () => {
  const { proved, open, sides, roots, graph } = prove(wgsl);
  assert.ok(proved);
  assert.deepEqual(open, []);
  assert.deepEqual(roots.glsl, roots.wgsl);
  assert.equal(sides.filter((side) => side && side !== 'both').length, 0);
  assert.ok(behind(graph, roots.wgsl).size > 3000, 'and not because nothing was compared');
});

test('the graph computes what the shader does, to the last bit', () => {
  const random = mulberry32(21);
  const { graph, roots } = prove(wgsl);
  const glsl = compileGlsl(updateVertex);
  for (let i = 0; i < 200; i++) {
    const { particle, input, index } = anyCase(random);
    const values = evaluate(graph, inputsOf(input, particle, index));
    const state = new Float32Array((index + 1) * 4);
    state.set(particle, index * 4);
    for (const shader of [glsl, wgsl]) {
      if (shader === glsl && index >= input.count) continue; // Never drawn.
      const expected = interpret(shader, { uniforms: uniformsFor(shader.language, input), state, index }).state;
      roots[shader.language].forEach((root, k) => assert.ok(Object.is(values[root], expected[k]), `${shader.language} ${STATE[k]}: ${values[root]} and ${expected[k]}`));
    }
  }
});

test('any program means the same in both languages, and its graph gives its numbers', () => forAll(gen.int(0, 2 ** 31), (seed) => {
  const random = mulberry32(seed);
  const texts = randomShader(random);
  const graph = createGraph();
  const nameOf: InputName = ({ name }, k) => `${name.replace(/^u_|^sim\./, '')} ${k}`;
  const shaders = [compileGlsl(texts.glsl), compileWgsl(texts.wgsl)];
  const [one, other] = shaders.map((shader) => meaning(shader, graph, nameOf).roots);
  assert.deepEqual(one, other);
  for (let i = 0; i < 10; i++) {
    const f = () => Math.fround(gen.float(-4, 4)(random));
    const state = [f(), f(), f(), f()];
    const uniforms: Invocation['uniforms'] = { u_scale: [f()], u_offset: [f(), f(), f()], u_seed: [gen.int(0, 2 ** 32 - 1)(random)] };
    const inputs = Object.fromEntries([...Object.entries(uniforms).flatMap(([name, value]) => value.map((v, k) => [`${name.slice(2)} ${k}`, v])), ...STATE.map((name, k) => [name, state[k]]), ['index', 0]]);
    const values = evaluate(graph, inputs);
    interpret(shaders[0], { uniforms, state }).state.forEach((value, k) => assert.ok(Object.is(values[one[k]], value), `${k}: ${values[one[k]]} and ${value}\n${texts.glsl}`));
  }
}, { runs: 60 }));

test('what looks harmless and is, is proved; what is not proved is where the numbers part', async () => {
  const changes = rearrangements(wgsl);
  const swaps = changes.filter(({ kind }) => kind === 'swap');
  const regroups = changes.filter(({ kind }) => kind === 'regroup');
  assert.ok(swaps.length > 40 && regroups.length > 4, `${swaps.length} and ${regroups.length}`);
  for (const change of swaps) assert.ok(prove(compileWgsl(withFault(change))).proved, change.now);
  let caught = 0;
  for (const change of regroups) {
    assert.ok(!prove(compileWgsl(withFault(change))).proved, change.now);
    caught += (await startHunt(withFault(change), mulberry32(2))).search(20_000) ? 1 : 0;
  }
  assert.ok(caught > 0, 'moving a bracket can move a particle');
});

test('no fault that a particle shows is ever proved harmless', async () => {
  for (const [i, fault] of faultsOf().entries()) {
    if (i % 5 || isSameNumber(fault)) continue;
    let broken;
    try {
      broken = compileWgsl(withFault(fault));
    } catch {
      continue;
    }
    const { proved, open } = prove(broken);
    if (proved) assert.equal((await startHunt(withFault(fault), mulberry32(i))).search(3000), null, `${fault.was} → ${fault.now}`);
    else assert.ok(open.length > 0);
  }
});

test('what the site plugs into is told apart from what the shader computes', () => {
  const same = interfaceOf(simulation);
  assert.equal(interfaceOf(simulation.replace('* 0.06', '* 0.07').replace('// xy in field space, per second', '')), same);
  assert.equal(interfaceOf(`${simulation}\nfn more(x: f32) -> f32 { return x; }`), same);
  for (const [was, now] of [['velocity: vec4f', 'velocity: vec3f'], ['@workgroup_size(256)', '@workgroup_size(1)'], ['@binding(1)', '@binding(0)'], ['fn main', 'fn mine'], ['id: vec3u', 'id: vec2u']]) {
    assert.ok(simulation.includes(was));
    assert.notEqual(interfaceOf(simulation.replace(was, now)), same, now);
  }
});

test('many early returns stay cheap, and an integer has no negative zero', () => {
  const early = Array.from({ length: 40 }, (_, i) => `if (p.x > ${i}.5) { if (p.y > ${i}.25) { return; } }`).join('\n  ');
  const started = performance.now();
  assert.ok(!prove(compileWgsl(simulation.replace('  let scale', `  let q = state; var p = q.xy;\n  ${early}\n  p = p + p;\n  let scale`).replace('var p = (state', 'p = (state'))).proved);
  assert.ok(performance.now() - started < 1500);
  const zero = compileWgsl(simulation.replace('  let scale', '  let z: i32 = -0;\n  let scale').replace('vec4f(unit, age, state.w)', 'vec4f(unit, age, state.w + f32(z))'));
  assert.ok(!prove(zero).proved, 'x + 0 is not x');
});

test('rules that only hold on paper are not used', () => {
  const graph = createGraph();
  const [a, b, c] = ['a', 'b', 'c'].map((name) => graph.input(name, 'f32'));
  const n = (value: number) => graph.constant(value, 'f32');
  const { binary, negate, select } = graph;
  const same = [
    [binary('+', a, b), binary('+', b, a)],
    [binary('-', a, b), binary('+', negate(b), a)],
    [binary('*', negate(a), b), negate(binary('*', b, a))],
    [binary('/', a, n(4)), binary('*', n(0.25), a)],
    [binary('+', a, a), binary('*', a, n(2))],
    [binary('+', a, n(-0)), a],
    [binary('>', a, b), binary('<', b, a)],
    [select(binary('!=', a, b), a, c), select(binary('==', b, a), c, a)],
  ];
  const different = [
    [binary('+', binary('+', a, b), c), binary('+', a, binary('+', b, c))],
    [binary('+', a, n(0)), a], // −0 + 0 is 0.
    [binary('-', a, a), n(0)], // Not for an infinity.
    [binary('*', a, n(0)), n(0)],
    [binary('/', a, n(3)), binary('*', a, n(Math.fround(1 / 3)))],
    [graph.not(binary('<', a, b)), binary('>=', a, b)], // A NaN is neither.
    [negate(binary('+', a, b)), binary('-', negate(a), b)], // 0 and −0 again.
  ];
  same.forEach(([x, y], i) => assert.equal(x, y, `same ${i}`));
  different.forEach(([x, y], i) => assert.notEqual(x, y, `different ${i}`));
});

test('the drawing puts every node after what it is computed from', () => {
  const { graph, roots } = prove(wgsl);
  const shown = behind(graph, roots.glsl);
  const places = layOut(graph.nodes, shown);
  for (const id of shown) {
    const { x, y } = places[id]!;
    assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1);
    for (const arg of graph.nodes[id].args) assert.ok(places[arg]!.x < x);
  }
});
