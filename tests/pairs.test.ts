/**
 * Numbers in pairs of floats. The arithmetic is GLSL, so the site's own compiler runs it, with the rounding of a GPU, and ordinary
 * JavaScript numbers say what should have come out.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { compileFragment } from '../src/lib/shader/fragment.ts';
import { pairOf, pairsFor } from '../src/lib/shader/pairs.ts';
import { quicken } from '../src/lib/shader/quick.ts';
import { forAll, type Random } from './support/property.ts';

/** Computes something of two pairs, `a` and `b`. */
function calculator(formula: string, before = '') {
  const run = quicken(compileFragment(`out vec4 colour;
const uint w_nil = 0u;
${pairsFor(formula + before)}
void main() { vec2 a = gl_FragCoord.xy, b = gl_FragCoord.zw; ${before} colour = vec4(${formula}, 0.0, 1.0); }`, true));
  return (a: number, b = 0) => {
    const halves = [a, b].flatMap((v) => [Math.fround(v), Number.isFinite(v) ? Math.fround(v - Math.fround(v)) : 0]);
    return [...run({ uniforms: {}, inputs: { place: halves } }).colour].slice(0, 2);
  };
}
/** A number that a pair can hold, of some size. */
const between = (low: number, high: number) => (random: Random) => {
  const value = low + (high - low) * random();
  return Math.fround(value) + Math.fround(value - Math.fround(value));
};
/** As many bits as a result has right, of 53. */
const bitsOf = (found: number, meant: number, unit = Math.abs(meant)) => (found === meant ? 53 : -Math.log2(Math.abs(found - meant) / unit));

const wide = between(-50, 50);
const near = between(-0.999, 0.999);
const size = between(0.001, 80);
/** Formula, what it means, what goes in, how many bits have to be right, and of what, if not of the result. */
const CASES: Array<[formula: string, meant: (a: number, b: number) => number, a: (random: Random) => number, b: (random: Random) => number, bits: number, unit?: (a: number, b: number) => number]> = [
  ['w_add(a, b)', (a, b) => a + b, wide, wide, 45, (a, b) => Math.max(Math.abs(a), Math.abs(b))],
  ['w_add1(a, b.x)', (a, b) => a + Math.fround(b), wide, wide, 45, (a, b) => Math.max(Math.abs(a), Math.abs(b))],
  ['w_mul(a, b)', (a, b) => a * b, wide, wide, 44],
  ['w_mul1(a, b.x)', (a, b) => a * Math.fround(b), wide, wide, 44],
  ['w_div(a, b)', (a, b) => a / b, wide, size, 43],
  ['w_mod(a, b)', (a, b) => a - b * Math.floor(a / b), wide, between(1, 9), 40, () => 50],
  ['w_fract(a)', (a) => a - Math.floor(a), wide, near, 41, () => 50],
  ['w_floor(a)', Math.floor, wide, near, 53],
  ['w_ceil(a)', Math.ceil, wide, near, 53],
  ['w_trunc(a)', Math.trunc, wide, near, 53],
  ['w_abs(a)', Math.abs, wide, near, 53],
  ['w_sign(a)', Math.sign, wide, near, 53],
  ['w_min(a, b)', Math.min, wide, wide, 53],
  ['w_max(a, b)', Math.max, wide, wide, 53],
  ['w_clamp(a, vec2(-3.0, 0.0), vec2(4.0, 0.0))', (a) => Math.min(4, Math.max(-3, a)), wide, near, 53],
  ['w_step(b, a)', (a, b) => (a < b ? 0 : 1), wide, wide, 53],
  ['w_mix(a, b, vec2(0.25, 0.0))', (a, b) => a + (b - a) * 0.25, wide, wide, 42, () => 50],
  ['w_smoothstep(vec2(0.0), vec2(1.0, 0.0), a)', (a) => { const t = Math.min(1, Math.max(0, a)); return t * t * (3 - 2 * t); }, near, near, 43],
  ['w_sqrt(a)', Math.sqrt, size, near, 43],
  ['w_inversesqrt(a)', (a) => 1 / Math.sqrt(a), size, near, 42],
  ['w_exp(a)', Math.exp, wide, near, 38],
  ['w_exp2(a)', (a) => 2 ** a, wide, near, 38],
  ['w_log(a)', Math.log, size, near, 40, (a) => Math.max(1, Math.abs(Math.log(a)))],
  ['w_log2(a)', Math.log2, size, near, 40, (a) => Math.max(1, Math.abs(Math.log2(a)))],
  ['w_pow(a, b)', (a, b) => a ** b, size, between(-6, 6), 38],
  ['w_sin(a)', Math.sin, wide, near, 40, () => 1],
  ['w_cos(a)', Math.cos, wide, near, 40, () => 1],
  ['w_sin(a)', Math.sin, between(-1e10, 1e10), near, 34, () => 1],
  ['w_cos(a)', Math.cos, between(-1e8, 1e8), near, 36, () => 1],
  ['w_pow(a, b)', (a, b) => a ** b, size, (random) => Math.floor(random() * 20) - 10, 38],
  ['w_tan(a)', Math.tan, near, near, 40],
  ['w_asin(a)', Math.asin, near, near, 38, () => 1],
  ['w_acos(a)', Math.acos, near, near, 38, () => 1],
  ['w_atan(a)', Math.atan, wide, near, 40, () => 1],
  ['w_atan2(a, b)', Math.atan2, wide, wide, 40, () => 1],
  ['w_sinh(a)', Math.sinh, between(-9, 9), near, 38],
  ['w_cosh(a)', Math.cosh, between(-9, 9), near, 38],
  ['w_tanh(a)', Math.tanh, between(-9, 9), near, 38],
  ['w_asinh(a)', Math.asinh, wide, near, 38, () => 4],
  ['w_acosh(a)', Math.acosh, between(1.1, 80), near, 38, () => 4],
  ['w_atanh(a)', Math.atanh, near, near, 38, () => 4],
  ['w_radians(a)', (a) => (a * Math.PI) / 180, wide, near, 43],
  ['w_degrees(a)', (a) => (a * 180) / Math.PI, wide, near, 43],
];

test('every function of a pair has nearly twice the bits of a float', () => {
  for (const [formula, meant, first, second, bits, unit] of CASES) {
    const compute = calculator(formula);
    forAll((random) => [first(random), second(random)] as const, ([a, b]) => {
      const [high, low] = compute(a, b);
      const right = bitsOf(high + low, meant(a, b), unit?.(a, b));
      assert.ok(right >= bits, `${formula} of ${a} and ${b}: ${right.toFixed(1)} bits right, not ${bits}`);
      // The first half alone is the best float there is, or no other pair would be told apart from it.
      assert.equal(high, Math.fround(high + low), formula);
    }, { runs: 60 });
  }
});

test('a sum and a product of floats lose nothing at all', () => {
  const sum = calculator('w_two(a.x, b.x)');
  const product = calculator('w_times(a.x, b.x)');
  // Close enough in size that a double holds the exact answer.
  const float = (random: Random) => Math.fround((random() - 0.5) * 2 ** (random() * 20));
  forAll((random) => [float(random), float(random)] as const, ([a, b]) => {
    const [s, e] = sum(a, b);
    assert.equal(s + e, a + b);
    const [p, d] = product(a, b);
    assert.equal(p + d, a * b);
  }, { runs: 400 });
});

test('no compiler finds two operations in a row that it could shorten', () => {
  const text = pairsFor('w_add(a, b) w_mul(a, b) w_add1(a, 1.0) w_mul1(a, 1.0)');
  // A result that is kept is a plain number for whatever comes next.
  let left = text.replace(/&&?|\|\||0x\w+|\bfloat |\bvec2 /g, ' ').replace(/w_keep\(float x\).*/, '').replace(/float\(|uint\(/g, '(');
  for (let before = ''; before !== left; ) [before, left] = [left, left.replace(/w_keep\([\w.]+ [-+*/] [\w.]+\)/g, 'x')];
  assert.deepEqual(left.match(/[\w.)]+ [-+*/] [\w.(]+/g), null);
});

test('numbers that lie next to one another for a float are told apart', () => {
  const [a, b] = [1 + 2 ** -40, 1 + 2 ** -39];
  assert.equal(Math.fround(a), Math.fround(b));
  const both = (formula: string) => calculator(`vec2(${formula} ? 1.0 : 0.0, 0.0)`)(a, b)[0];
  assert.deepEqual([both('w_lt(a, b)'), both('w_lt(b, a)'), both('w_le(a, a)'), both('w_eq(a, b)'), both('w_eq(a, a)')], [1, 0, 1, 0, 1]);
  // Just below a whole number, where the first half alone is that number.
  const below = 7 - 2 ** -30;
  assert.deepEqual([calculator('w_floor(a)')(below)[0], calculator('w_ceil(a)')(below)[0], calculator('w_round(a)')(6.5 - 2 ** -30)[0], calculator('w_roundEven(a)')(6.5)[0], calculator('w_roundEven(a)')(7.5)[0]], [6, 7, 6, 6, 8]);
});

test('whole numbers come through a pair unchanged', () => {
  // As a float, most of these would be another number.
  for (const n of [0, 1, 16777217, 2147483647, -2147483647, 4294967295]) {
    const [made, kept] = n < 0 ? ['w_toint(a)', 'w_int(n)'] : ['w_touint(a)', 'w_uint(n)'];
    const [halves, same] = [calculator('vec2(n >> 16, n & 65535)', `int n = int(${made});`)(n), calculator(`vec2(w_eq(${kept}, a) ? 1.0 : 0.0, 0.0)`, `${n < 0 ? 'int' : 'uint'} n = ${made};`)(n)];
    assert.equal((halves[0] * 65536 + halves[1]) | 0, n | 0);
    assert.equal(same[0], 1, String(n));
  }
});

test('powers of two and their logarithms are not off by a hair', () => {
  // Or floor(log2(8.0)) could be 2.
  for (let n = -126; n <= 126; n++) {
    assert.deepEqual([...calculator('w_log2(a)')(2 ** n)], [n, 0]);
    assert.deepEqual([...calculator('w_exp2(a)')(n)], [2 ** n, 0]);
  }
});

test('what is no number, or endless, stays so and spreads to nothing else', () => {
  for (const [formula, a, b, meant] of [
    ['w_div(a, b)', 1, 0, Infinity], ['w_div(a, b)', -1, 0, -Infinity], ['w_div(a, b)', 1, Infinity, 0], ['w_add(a, b)', Infinity, 1, Infinity], ['w_mul(a, b)', Infinity, -2, -Infinity],
    ['w_exp(a)', 200, 0, Infinity], ['w_exp(a)', -200, 0, 0], ['w_log(a)', 0, 0, -Infinity], ['w_sqrt(a)', 0, 0, 0], ['w_pow(a, b)', 0, 2, 0], ['w_min(a, b)', Infinity, 3, 3], ['w_atan(a)', Infinity, 0, Math.PI / 2],
  ] as const) {
    const [high, low] = calculator(formula)(a, b);
    assert.ok(Object.is(high, Math.fround(meant)), `${formula} of ${a} and ${b} is ${high}`);
    assert.ok(Number.isFinite(low), `${formula} of ${a} and ${b} has ${low} for a second half`);
  }
  assert.ok(Number.isNaN(calculator('w_sqrt(a)')(-1)[0]));
  assert.ok(Number.isNaN(calculator('w_log(a)')(-1)[0]));
});

test('a text gets the functions that it calls, those that they call, and no others', () => {
  const names = (text: string) => [...pairsFor(text).matchAll(/^\w+ (w_\w+)\(/gm)].map(([, name]) => name);
  assert.deepEqual(names('nothing'), []);
  assert.deepEqual(names('w_abs(a)'), ['w_abs']);
  assert.deepEqual(names('w_add(a, b)'), ['w_keep', 'w_tidy', 'w_two', 'w_quick', 'w_add']);
  assert.equal(pairOf(0.1), `vec2(${Number(Math.fround(0.1).toPrecision(9))}, ${Number(Math.fround(0.1 - Math.fround(0.1)).toPrecision(9))})`);
});
