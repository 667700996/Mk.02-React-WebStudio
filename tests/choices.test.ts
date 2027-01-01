/**
 * One of two: `^^` between bools, and `mix` where bools choose. Every engine that a visitor's program goes through has to make the same of
 * them, so random programs full of both are held against each other, in both languages.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { ALONG, derive } from '../src/lib/shader/derive.ts';
import { exactly } from '../src/lib/shader/exact.ts';
import { compileFragment, invocationFor, type Moment } from '../src/lib/shader/fragment.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { createGraph, evaluate } from '../src/lib/shader/graph.ts';
import { interpret } from '../src/lib/shader/interpret.ts';
import type { Expr } from '../src/lib/shader/ir.ts';
import { quicken } from '../src/lib/shader/quick.ts';
import { rangesOf } from '../src/lib/shader/ranges.ts';
import { unrounded } from '../src/lib/shader/rounding.ts';
import { meaning, STATE } from '../src/lib/shader/symbolic.ts';
import { load } from '../src/lib/shader/wasm.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { widen } from '../src/lib/shader/widen.ts';
import { writeShader } from '../src/lib/shader/write.ts';
import { forAll, gen, mulberry32, type Random } from './support/property.ts';

type Pair = { glsl: string; wgsl: string };

const COMPILERS = { glsl: compileGlsl, wgsl: compileWgsl };
const LANGUAGES = ['glsl', 'wgsl'] as const;
const seeds = gen.int(0, 2 ** 31);

/** A program of one expression. Its numbers are short, so that nothing is rounded and no comparison hangs on the last bit. */
function randomChoice(random: Random): Pair {
  const some = <T>(from: readonly T[]) => from[Math.floor(random() * from.length)];
  const join = (parts: Pair[], write: (parts: string[], language: keyof Pair) => string): Pair => ({
    glsl: write(parts.map(({ glsl }) => glsl), 'glsl'), wgsl: write(parts.map(({ wgsl }) => wgsl), 'wgsl'),
  });
  const vector = (size: number, language: keyof Pair) => (language === 'glsl' ? `vec${size}` : `vec${size}f`);

  const floats = (size: number, depth: number): Pair => {
    if (depth === 0) {
      const letters = Array.from({ length: size }, () => some([...'xyzw'])).join('');
      const numbers = Array.from({ length: size }, () => (Math.floor(random() * 33 - 16) / 8).toFixed(3));
      return random() < 0.6 ? { glsl: `a_state.${letters}`, wgsl: `state.${letters}` }
        : join([], (_, language) => (size === 1 ? `(${numbers})` : `${vector(size, language)}(${numbers})`));
    }
    const [a, b] = [floats(size, depth - 1), floats(size, depth - 1)];
    if (random() < 0.3) return join([a, b], ([x, y]) => `(${x} ${size % 2 ? '+' : '-'} ${y})`);
    // Only WGSL lets one bool choose between two vectors.
    if (random() < 0.3) return join([a, b, bool(depth - 1)], ([x, y, which], language) => (language === 'wgsl' ? `select(${x}, ${y}, ${which})` : `mix(${x}, ${y}, ${size > 1 ? `bvec${size}` : 'bool'}(${which}))`));
    return join([a, b, bools(size, depth - 1)], ([x, y, which], language) => `${language === 'glsl' ? 'mix' : 'select'}(${x}, ${y}, ${which})`);
  };
  const bools = (size: number, depth: number): Pair => {
    if (size === 1) return bool(depth);
    if (random() < 0.5) return join(Array.from({ length: size }, () => bool(depth)), (parts, language) => `${language === 'glsl' ? `bvec${size}` : `vec${size}<bool>`}(${parts})`);
    return join([floats(size, 0), floats(size, 0)], ([x, y], language) => (language === 'glsl' ? `lessThan(${x}, ${y})` : `(${x} < ${y})`));
  };
  const bool = (depth: number): Pair => {
    if (depth <= 0) return join([floats(1, 0), floats(1, 0)], ([x, y]) => `(${x} < ${y})`);
    const parts = [bool(depth - 1), bool(depth - 1), bool(depth - 1)];
    return some([
      () => join(parts, ([a, b]) => `(${a} == ${b})`),
      () => join(parts, ([a, b], language) => `!(${a} ${language === 'glsl' ? '^^' : '!='} ${b})`),
      () => join(parts, ([a, b, c], language) => (language === 'glsl' ? `(${a} || ${b} ^^ ${c})` : `(${a} || (${b} != ${c}))`)),
      () => join(parts, ([a, b, c], language) => (language === 'glsl' ? `(${a} && ${b} ^^ ${c})` : `((${a} && ${b}) != ${c})`)),
    ])();
  };

  const result = join(some([[4], [3, 1], [1, 2, 1]]).map((size) => floats(size, 3)), (parts, language) => `${vector(4, language)}(${parts})`);
  return {
    glsl: `#version 300 es\nin vec4 a_state;\nout vec4 v_state;\nvoid main() { v_state = ${result.glsl}; }`,
    wgsl: `@group(0) @binding(1) var<storage, read_write> particles: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) { let state = particles[id.x]; particles[id.x] = ${result.wgsl}; }`,
  };
}

const somewhere = (random: Random) => Array.from({ length: 4 }, () => Math.floor(random() * 65 - 32) / 8);
/** A nought is a nought: whether it has a sign is no matter of who chose it. */
const alike = (a: ArrayLike<number>, b: ArrayLike<number>, what: string) => assert.deepEqual(Array.from(a, (v) => v + 0), Array.from(b, (v) => v + 0), what);

test('whoever runs, proves, bounds or rewrites a choice comes to the same', async () => {
  const cases: Array<{ random: Random; texts: Pair }> = [];
  forAll(seeds, (seed) => {
    const random = mulberry32(seed);
    const texts = randomChoice(random);
    cases.push({ random, texts });
    const graph = createGraph();
    const shaders = LANGUAGES.map((language) => COMPILERS[language](texts[language]));
    const roots = shaders.map((shader) => meaning(shader, graph, ({ name }) => name).roots);
    assert.deepEqual(roots[0], roots[1], 'the same graph from both languages');
    const state = somewhere(random);
    const expected = interpret(shaders[0], { uniforms: {}, state }).state;
    alike(roots[0].map((root) => evaluate(graph, { ...Object.fromEntries(STATE.map((name, k) => [name, state[k]])), index: 0 })[root]), expected, 'graph');
    for (const [i, shader] of shaders.entries()) {
      alike(interpret(shader, { uniforms: {}, state }).state, expected, LANGUAGES[i]);
      for (const to of LANGUAGES) alike(interpret(COMPILERS[to](writeShader(shader, to)), { uniforms: {}, state }).state, expected, `${LANGUAGES[i]} → ${to}\n${writeShader(shader, to)}`);

      const wide = random() * 4;
      const { of } = rangesOf(shader, { state: state.map((value) => [value - wide, value + wide] as const), uniforms: {} });
      for (let run = 0; run < 4; run++) {
        const { trace } = interpret(shader, { uniforms: {}, state: state.map((value) => Math.fround(value + (random() * 2 - 1) * wide * 0.99)) });
        trace.nodes.forEach((node, event) => of.get(node as Expr)?.forEach(({ low, high }, k) => {
          const value = trace.values[event][k];
          assert.ok(value >= low && value <= high, `${shader.source.slice(node.start, node.end)}: ${value} is not within ${low} … ${high}`);
        }));
      }
    }
  }, { runs: 80 });

  for (const { random, texts } of cases.slice(0, 60)) {
    const state = new Float32Array(Array.from({ length: 4 }, () => somewhere(random)).flat());
    for (const language of LANGUAGES) {
      const shader = COMPILERS[language](texts[language]);
      for (const [what, each] of [['WebAssembly', shader], ['whole numbers', exactly(shader)]] as const) {
        const engine = await load(each, 4);
        engine.state.set(state);
        engine.run(0, 4);
        for (let i = 0; i < 4; i++) alike(engine.state.slice(i * 4, i * 4 + 4), interpret(shader, { uniforms: {}, state, index: i }).state, `${what}\n${texts[language]}`);
      }
    }
  }
});

test('a choice has the slope of what was chosen', () => forAll(seeds, (seed) => {
  const random = mulberry32(seed);
  const [state, along] = [somewhere(random), somewhere(random)];
  const body = (choice: string) => compileGlsl(`in vec4 a_state; out vec4 v_state; void main() { vec4 no = a_state * a_state.x; vec4 yes = vec4(a_state.yz * 3.0, 1.0, a_state.w); bool one = a_state.x < 0.5; bool other = a_state.y < 0.0; ${choice} }`);
  const [chosen, branched] = [
    body('v_state = mix(no, yes, bvec4(one ^^ other, one, other, one || !one)) + mix(vec4(2.0), no, bvec4(other));'),
    body('vec4 r = no; vec4 q = vec4(2.0); if (one != other) { r.x = yes.x; } if (one) { r.y = yes.y; } if (other) { r.z = yes.z; q = no; } r.w = yes.w; v_state = r + q;'),
  ].map((shader) => interpret(derive(shader), { uniforms: { [ALONG]: along }, state }).state);
  alike(chosen, branched, `at ${state} along ${along}`);
}));

const HEAD = 'uniform vec2 u_resolution; out vec4 colour;\n';
const MOMENT: Moment = { width: 64, height: 48, time: 1, frame: 1, pointer: { x: 0, y: 0 } };

test('the quick runner and the pairs of floats choose alike', () => forAll(seeds, (seed) => {
  const { glsl } = randomChoice(mulberry32(seed));
  const fragment = compileFragment(glsl
    .replace('in vec4 a_state;', '#define a_state ((gl_FragCoord - vec4(32.0, 24.0, 0.0, 0.0)) * vec4(0.125, 0.25, 1.0, 1.0))').replaceAll('v_state', 'colour'));
  const wide = widen(fragment, invocationFor(fragment, MOMENT, 0, 0), 'vec2 w_across() { return vec2(gl_FragCoord.x, 0.0); }\nvec2 w_up() { return vec2(gl_FragCoord.y, 0.0); }');
  const paired = compileFragment(`out vec4 colour;\nconst uint w_nil = 0u;\n${wide}\nvoid main() { vec2 r, g, b, a; wide_main(r, g, b, a); colour = vec4(r.x + r.y, g.x + g.y, b.x + b.y, a.x + a.y); }`, true);
  for (const [x, y] of [[3, 5], [30, 26], [60, 11]]) {
    const invocation = invocationFor(fragment, MOMENT, x, y);
    const expected = interpret(fragment, invocation).outputs.target;
    alike(quicken(fragment)(invocation).colour, expected, `quick\n${glsl}`);
    alike(unrounded(() => interpret(fragment, invocation)).outputs.target, expected, 'something was rounded');
    alike(interpret(paired, invocationFor(paired, MOMENT, x, y)).outputs.target, expected, `pairs\n${glsl}`);
  }
}, { runs: 60 }));

const colour = (body: string, above = '') => {
  const fragment = compileFragment(`${HEAD}${above}\nvoid main() { ${body} }`);
  return [...interpret(fragment, invocationFor(fragment, MOMENT, 3, 2)).outputs.target];
};

test('^^ binds less than && and more than ||, and always asks both sides', () => {
  assert.deepEqual(colour('bool t = true; bool f = false; colour = vec4(t || t ^^ t, t ^^ t && f, f && t ^^ t, t ^^ t ^^ t);'), [1, 1, 1, 1]);
  assert.deepEqual(colour('float n = 0.0; bool a = true ^^ asked(n); bool b = false ^^ asked(n); colour = vec4(n, a, b, 1.0);', 'bool asked(inout float n) { n += 1.0; return true; }'), [2, 0, 1, 1]);
});

test('bools choose for every size, and what no GPU would take is refused', () => {
  assert.deepEqual(colour('colour = vec4(mix(1.0, 2.0, true), mix(vec3(1.0, 2.0, 3.0), vec3(4.0, 5.0, 6.0), bvec3(true, false, true)));'), [2, 4, 2, 6]);
  assert.deepEqual(colour('vec2 v = mix(vec2(1.0), vec2(2.0), greaterThan(gl_FragCoord.xy, vec2(3.0))); colour = mix(vec4(v, v), vec4(9.0), bvec4(false, false, true, false));'), [2, 1, 9, 1]);
  // The side that is not chosen leaves no trace, even if it is no number.
  assert.deepEqual(colour('float none = 0.0; colour = vec4(mix(none / none, 3.0, true));'), [3, 3, 3, 3]);
  for (const [body, why] of [
    ['colour = vec4(mix(vec3(1.0), vec3(2.0), true), 1.0);', /mix does not take bool here/],
    ['colour = vec4(mix(1.0, vec2(2.0), bvec2(true)), 1.0, 1.0);', /mix does not take float here/],
    ['colour = vec4(select(1.0, 2.0, true));', /Nothing called select/],
    ['colour = vec4(true ^^ 1.0);', /bool \^\^ float has no meaning/],
    ['colour = vec4(bvec2(true) ^^ bvec2(true), 1.0, 1.0);', /\^\^ .*has no meaning/],
  ] as const) assert.throws(() => colour(body), why);
  const line = (condition: string) => `@group(0) @binding(1) var<storage, read_write> particles: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) { let s = particles[id.x]; let b = ${condition}; particles[id.x] = s; }`;
  assert.throws(() => compileWgsl(line('(s.x > 0.0) ^^ (s.y > 0.0)')), /WGSL has no \^\^/);
  assert.throws(() => compileWgsl(line('s.x > 0.0 != s.y > 0.0')), /WGSL wants parentheses/);
});
