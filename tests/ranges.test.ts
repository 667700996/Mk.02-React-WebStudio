import { hostile } from './support/hostile.ts'; // First: it changes how the others round.
import assert from 'node:assert/strict';
import test from 'node:test';
import { easePointer, movePointer, restingPointer } from '../src/lib/field/pointer.ts';
import { updateVertex } from '../src/lib/field/shaders.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { interpret } from '../src/lib/shader/interpret.ts';
import type { Expr, Shader, Statement } from '../src/lib/shader/ir.ts';
import { isAnything } from '../src/lib/shader/enclose.ts';
import { rangesOf, type Limits, type Premises, type Range } from '../src/lib/shader/ranges.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { BOX } from '../src/lib/trace/box.ts';
import { createCheck, findLoss, premisesFor, proofFrom, proveLongest, type Setting } from '../src/lib/trace/limits.ts';
import { compileField, uniformsFor, type Language } from '../src/lib/trace/twin.ts';
import { forAll, gen, mulberry32, type Random } from './support/property.ts';
import { extremeShader } from './support/extremes.ts';
import { randomShader } from './support/shaders.ts';

const DAY = 86_400;
const YEAR = 365.25 * DAY;
const SETTING: Setting = { seconds: DAY, aspect: [1.6, 1.6], dt: [1 / 60, 1 / 60], pointer: [0, 1] };

/** The site's own simulation, with another potential in it. */
const withFlow = (body: string) => compileGlsl(updateVertex.replace(/(float potential\(vec2 p, float t\) \{)[\s\S]*?\n\}/, (_, head: string) => `${head}\n${body}\n}`));
const proofOf = (shader: Shader, language: Language, setting: Partial<Setting> = {}) => {
  const premises = premisesFor(shader, language, { ...SETTING, ...setting });
  const ranges = rangesOf(shader, premises);
  return { premises, ranges, proof: proofFrom(ranges) };
};

const holds = (value: number, range: Range) => isAnything(range) || (value >= range.low && value <= range.high);

/** A value between two limits, and often one of the limits. */
const pick = (random: Random, [low, high]: Limits, whole: boolean) => {
  const way = random();
  const value = way < 0.15 ? low : way > 0.85 ? high : low + random() * (high - low);
  return whole ? Math.floor(value) : Math.fround(value);
};

/** Runs a shader on inputs from within the premises: every value must be within the ranges, on a kind GPU and on a hostile one. */
function check(shader: Shader, premises: Premises, of: ReadonlyMap<Expr | Statement, readonly Range[]>, random: Random, runs: number) {
  for (let i = 0; i < runs; i++) {
    const uniforms = Object.fromEntries(shader.uniforms.map(({ name, type }) => [name, premises.uniforms[name].map((limits) => pick(random, limits, type.scalar !== 'f32'))]));
    const state = premises.state.map((limits) => pick(random, limits, false));
    const run = () => interpret(shader, { uniforms, state });
    const { trace } = i % 2 ? hostile(random, run) : run();
    trace.nodes.forEach((node, event) => {
      const ranges = of.get(node as Expr);
      if (node.op !== 'join') assert.ok(ranges, `${node.op} has no range`);
      ranges?.forEach((range, k) => assert.ok(holds(trace.values[event][k], range), `${shader.source.slice(node.start, node.end)}: ${trace.values[event][k]} is not within ${range.low} … ${range.high}`));
    });
  }
}

test('no value of any program is ever outside its range', () => {
  forAll(gen.int(0, 2 ** 31), (seed) => {
    const random = mulberry32(seed);
    const text = randomShader(random);
    /** Wide limits, narrow ones, and single points. */
    const limits = (): Limits => {
      const at = gen.float(-4, 4)(random);
      return [at, at + [0, 0.01, 1, 6][Math.floor(random() * 4)]].map(Math.fround) as unknown as Limits;
    };
    for (const shader of [compileGlsl(text.glsl), compileWgsl(text.wgsl)]) {
      const premises: Premises = {
        state: [limits(), limits(), limits(), limits()],
        uniforms: Object.fromEntries(shader.uniforms.map(({ name, type }) => [name, Array.from({ length: type.size }, () => (type.scalar === 'f32' ? limits() : ([0, 2 ** 32 - 1] as const)))])),
      };
      check(shader, premises, rangesOf(shader, premises).of, random, 6);
    }
  }, { runs: 120 });
});

test('nor of programs that go to extremes', () => {
  forAll(gen.int(0, 2 ** 31), (seed) => {
    const random = mulberry32(seed);
    const limits = (): Limits => {
      const at = [0, 0, -1, -0.5, 1, 1e5, -1e8, 1e19][Math.floor(random() * 8)];
      return [at, at + [0, 0.01, 1, 6, 100, 1e7, 1e30][Math.floor(random() * 7)]].map(Math.fround) as unknown as Limits;
    };
    const shader = compileGlsl(extremeShader(random));
    const premises: Premises = { state: [limits(), limits(), limits(), limits()], uniforms: {} };
    const { of, state } = rangesOf(shader, premises);
    check(shader, premises, of, random, 40);
    const last = interpret(shader, { uniforms: {}, state: premises.state.map((each) => pick(random, each, false)) });
    last.state.forEach((value, k) => assert.ok(holds(value, state[k]), `the state: ${value} is not within ${state[k].low} … ${state[k].high}`));
  }, { runs: 150 });
});

/** A shader of one line, whose input `x` lies between two limits. */
function line(body: string, x: Limits, y: Limits = [0, 1]): { result: Range; shader: Shader; premises: Premises } {
  const shader = compileGlsl(`#version 300 es\nlayout(location = 0) in vec4 a_state;\nout vec4 v_state;\nfloat cell(vec2 p) { vec2 i = floor(p); vec2 f = p - i; return f.x; }\nvoid main() { float x = a_state.x; float y = a_state.y; float r = 0.0; ${body} v_state = vec4(r, 0.0, 0.0, 0.0); }`);
  const premises: Premises = { state: [x, y, [0, 1], [0, 1]], uniforms: {} };
  const { of, state } = rangesOf(shader, premises);
  check(shader, premises, of, mulberry32(3), 200);
  return { result: state[0], shader, premises };
}

const near = ({ low, high }: Range, [least, most]: Limits, slack = 1e-5) => {
  assert.ok(low <= least && low >= least - slack * (1 + Math.abs(least)), `${low} for ${least}`);
  assert.ok(high >= most && high <= most + slack * (1 + Math.abs(most)), `${high} for ${most}`);
};

test('where a number comes from is not forgotten', () => {
  const far = 100_000;
  near(line('r = x - x;', [-5, 5]).result, [0, 0]);
  near(line('r = x * x;', [-2, 3]).result, [0, 9]);
  near(line('r = (x + y) - y;', [1, 2], [0, 100]).result, [1, 2], 1e-3);
  near(line('r = x - floor(x);', [0, far]).result, [0, 1], 1e-2);
  // The fold on which the hash of the noise rests, with factors that 32 bits do not hold exactly.
  // A GPU that rounds down finds 289 where there is a 0.
  near(line('float i = floor(x); r = i - floor(i * (1.0 / 289.0)) * 289.0;', [0, far]).result, [0, 289], 0.02);
  // A chain that no straight line describes: a table does, and only for a whole number.
  near(line('float i = floor(x); float j = i - 7.0 * floor(i * 0.142857142857); r = abs(j - 3.0);', [0, 48]).result, [0, 3]);
  near(line('r = step(3.0, floor(x)) * floor(x);', [0, 6.5]).result, [0, 6]);
  near(line('float i = floor(x); r = i * (6.0 - i);', [0, 6.5]).result, [0, 9]);
});

test('where a number may overflow or be none at all, it can be anything', () => {
  for (const [body, x, y] of [
    ['r = exp(x * 100.0) * y;', [0, 4], [0, 1]],
    ['r = 1.0 / x;', [-1, 1], [0, 1]],
    // Too large on the way, though not at the end.
    ['r = x * 1e20 * 1e20 * 1e-20 * 1e-20;', [0, 1], [0, 1]],
    // A divisor so small that it may count as 0, and one so large that nothing is promised.
    ['r = 1e-38 / max(x * 1e-38, 3e-39);', [0, 1], [0, 1]],
    ['r = x / (y * 1e38 * 3.0);', [0, 1], [0.5, 1]],
  ] as Array<[string, Limits, Limits]>) assert.ok(isAnything(line(body, x, y).result), body);
  near(line('r = 1e-36 / max(x * 1e-36, 3e-37);', [0, 1]).result, [1, 3.3333], 1e-3);
  // Beside so large a number the prover’s own 64 bits lose the small one.
  near(line('float far = x * 1e19; if (far - y * 1e19 < 1.0) { r = 1.0; }', [1, 3], [1, 1.5]).result, [0, 1]);
  near(line('r = smoothstep(x * 1e19, -2.36, y);', [0, 5.5], [-3, 3]).result, [0, 1]);
});

test('whole numbers are exact up to 2²⁴ in a float, and up to 2³² in their own type', () => {
  near(line('float i = floor(x); r = (i + 1.0) - i;', [0, 1000]).result, [1, 1]);
  near(line('float i = floor(x); r = (i + 1.0) - i;', [0, 2 ** 24]).result, [0, 2], 2);
  near(line('int a = 33560000; if (x < 0.5) { a = 33554435; } if (a == 33554435) { r = 1.0; }', [0, 1]).result, [0, 1]);
});

test('a function that is asked again for close places answers for whole numbers as such', () => {
  const both = line('r = cell(floor(vec2(x, y) * 9.0)) + cell(vec2(x, y) * 5.0);', [0, 1]);
  assert.ok(both.result.high > 0.9);
});

test('a shader that is left early leaves what it had written', () => {
  const shader = compileGlsl('#version 300 es\nlayout(location = 0) in vec4 a_state;\nout vec4 v_state;\nvoid main() { if (a_state.x > 0.5) { v_state = vec4(9.0); return; } v_state = a_state; }');
  const { state } = rangesOf(shader, { state: [[0, 1], [0, 1], [0, 1], [0, 1]], uniforms: {} });
  assert.deepEqual(state.map(({ low, high }) => [low, high]), [[0, 9], [0, 9], [0, 9], [0, 9]]);
});

test('past a condition the rest knows what it said', () => {
  near(line('if (x > 1.0) { r = 1.0 / x; }', [-3, 4]).result, [0, 1]);
  near(line('if (x < 0.5) { x = 0.5; } r = 1.0 / x;', [-3, 4]).result, [0.25, 2]);
  near(line('if (!(x >= 1.0 && y >= 1.0)) { x = 1.0; } r = x;', [-3, 4], [-3, 4]).result, [1, 4]);
  near(line('if (x < 0.0 || x > 2.0) { x = 1.0; } r = x;', [-3, 4]).result, [0, 2]);
  near(line('if (x > 0.0) { r = x; } else { r = 1.0; }', [-3, 4]).result, [0, 4]);
  near(line('bool out_ = x < 0.0; if (out_) { x = 1.0; } r = x;', [-3, 4]).result, [0, 4]);
  // A condition about a number that has changed since says nothing.
  near(line('bool out_ = x < 0.0; x -= 2.0; if (out_) { x = 1.0; } r = x;', [-3, 4]).result, [-5, 2]);
  // Two that name each other are not asked for ever.
  near(line('bool a = x < 0.0; bool b = a; a = b; if (a) { x = 1.0; } r = x;', [-3, 4]).result, [-3, 4]);
  // Nor does one that was asked in only one of two branches.
  near(line('bool low = y < 0.5; if (y > 0.2) { low = x < 0.0; } if (low) { x = 1.0; } r = x;', [-3, 4]).result, [-3, 4]);
  // Where a number may be none, a GPU may take either way, and no comparison brings it back.
  assert.ok(isAnything(line('float s = sqrt(x); if (s <= 2.0) { r = s; }', [-1, 9]).result));
  assert.ok(isAnything(line('float s = sqrt(x); r = max(s, 0.0);', [-1, 9]).result));
});

test('a result is rounded either way, and computed either way', () => {
  // What 64 bits do not hold beside a 1 still lifts it to the next number.
  assert.ok(line('r = x + 1e-20;', [1, 1]).result.high > 1);
  assert.ok(line('r = x - 1e-20;', [1, 1]).result.low < 1);
  // a + (b − a)c is exactly 1 here, and a(1 − c) + bc may be off by a little.
  const { low, high } = line('r = mix(x, 1.0, y);', [1, 1], [0.1, 0.1]).result;
  assert.ok(low < 1 && high > 1, `${low} … ${high}`);
});

test('a branch that cannot be taken is not looked at', () => {
  near(line('if (x > 5.0) { r = 1.0 / 0.0; } else { r = 2.0; }', [-3, 4]).result, [2, 2]);
  assert.equal(line('r = min(x, 9.0);', [-3, 4]).result.high, 4);
});

test('the field never breaks: on any canvas, wherever the pointer is, for a year', () => {
  for (const language of ['glsl', 'wgsl'] as const) {
    const shader = compileField(language);
    const { proof, ranges, premises } = proofOf(shader, language, { seconds: YEAR, aspect: [2 ** -14, 2 ** 14], dt: [0, 1 / 20], pointer: [-1000, 1000] });
    check(shader, premises, ranges.of, mulberry32(21), 40);
    assert.ok(proof.holds, language);
    assert.deepEqual(proof.suspects, []);
    ranges.state.forEach(({ low, high }, k) => assert.ok(low >= BOX[k][0] && high <= BOX[k][1]));
  }
});

test('the limits of the noise hardly depend on how long it runs', () => {
  const shader = compileField('glsl');
  const noise = (seconds: number) => {
    const { rows } = proofOf(shader, 'glsl', { seconds }).proof;
    return rows.find(({ start }) => shader.source.startsWith('return 105.0', start))!.ranges[0].high;
  };
  const [hour, day] = [3600, DAY].map(noise);
  // The noise itself stays within 1; the proof looks at its four corners one by one.
  assert.ok(hour > 1 && day > 1 && Math.max(hour, day) < 25, `${hour}, ${day}`);
});

test('the proof does not say what is not so', () => {
  // After ten years the whole numbers of the noise have outgrown 32 bits.
  assert.equal(proofOf(compileField('glsl'), 'glsl', { seconds: 10 * YEAR }).proof.holds, false);
  // Without a new birth for those who leave, they are gone.
  const shader = compileGlsl(updateVertex.replace('age >= 1.0 || outside', 'age >= 1.0'));
  assert.equal(proofOf(shader, 'glsl').proof.holds, false);
  // A looser edge is outside the box as well.
  assert.equal(proofOf(compileGlsl(updateVertex.replace('vec2(1.02)', 'vec2(1.03)')), 'glsl').proof.holds, false);
});

test('the limits of the gradients are the ones that 289 of them have', () => {
  const { proof } = proofOf(compileField('glsl'), 'glsl');
  const shader = compileField('glsl');
  const row = proof.rows.find(({ start, end }) => shader.source.slice(start, end).startsWith('p0 *= norm.x'))!;
  const most = [0, 0, 0];
  const f = Math.fround;
  for (let p = 0; p < 289; p++) {
    const seventh = f(0.142857142857);
    const j = p - 49 * Math.floor(f(f(p * seventh) * seventh));
    const a = Math.floor(f(j * seventh));
    const b = Math.floor(j - 7 * a);
    const [x, y] = [a, b].map((n) => f(f(n * f(seventh * 2)) + f(f(seventh / 2) - 1)));
    const h = f(f(1 - Math.abs(x)) - Math.abs(y));
    const fold = (value: number) => (h <= 0 ? f(value - f(Math.floor(value) * 2 + 1)) : value);
    const vector = [fold(x), fold(y), h];
    const length = vector.reduce((sum, value) => sum + value * value, 0);
    vector.forEach((value, k) => (most[k] = Math.max(most[k], Math.abs(value * (1.79284291400159 - 0.85373472095314 * length)))));
  }
  // Neither less, which would be wrong, nor much more. Where |x| + |y| is 1, rounding decides on which side of the fold a gradient lies.
  row.ranges.forEach(({ high }, k) => assert.ok(high >= most[k] - 1e-6 && high < most[k] * [1.72, 1.72, 1.02][k], `${high} for ${most[k]}`));
});

test('everything that a step is given lies within what the proof supposes', () => {
  const random = mulberry32(9);
  const pointer = restingPointer();
  const [first] = [premisesFor(compileField('glsl'), 'glsl', { ...SETTING, dt: [0, 1 / 20] })];
  let from: { x: number; y: number } | null = null;
  for (let i = 0; i < 4000; i++) {
    const inside = random() < 0.7;
    const [x, y] = [random(), random()];
    movePointer(pointer, x, y, inside ? from : null, random() * 40, 1.6);
    from = { x, y };
    easePointer(pointer, inside, random() / 20);
    const uniforms = uniformsFor('glsl', { time: random() * DAY, dt: random() / 20, aspect: 1.6, frame: i, count: 100, pointer });
    for (const [name, values] of Object.entries(uniforms)) values.forEach((value, k) => assert.ok(Math.fround(value) >= Math.fround(first.uniforms[name][k][0]) && Math.fround(value) <= Math.fround(first.uniforms[name][k][1]), `${name} ${k}: ${value}`));
  }
});

test('a flow that breaks is caught by a particle, and one that does not is proven', () => {
  const cases: Array<[body: string, holds: boolean, lost: boolean, suspect?: string]> = [
    ['return sin(p.x * 3.0) * cos(p.y * 3.0);', true, false],
    ['return 0.02 / max(length(p), 0.1);', true, false],
    ['float r = length(p); if (r < 0.1) { return 0.0; } return 0.02 / r;', true, false],
    ['return sqrt(p.x);', false, true, 'sqrt(p.x)'],
    // For fewer than one particle in a hundred.
    ['return sqrt(1.03 - p.y);', false, true, 'sqrt(1.03 - p.y)'],
    // For one in hundreds of millions, in the middle.
    ['return sqrt(dot(p, p) - 0.00000001);', false, true, 'sqrt(dot(p, p) - 0.00000001)'],
    ['return 1.0 / length(p);', false, false, '1.0 / length(p)'],
    // The code catches it, but WGSL lets a GPU take it for granted that there is nothing to catch.
    ['float s = sqrt(p.x); if (s >= 0.0) { return s; } return 0.0;', false, false, 'sqrt(p.x)'],
  ];
  for (const [body, proven, lost, suspect] of cases) {
    const shader = withFlow(`  ${body}`);
    const { proof, premises } = proofOf(shader, 'glsl');
    assert.equal(proof.holds, proven, body);
    assert.deepEqual(proof.suspects.map(({ start, end }) => shader.source.slice(start, end)), suspect ? [suspect] : [], body);
    if (proven) continue;
    const loss = findLoss(shader, premises, proof, mulberry32(4));
    assert.equal('particle' in loss, lost, body);
    if (!('particle' in loss)) continue;
    assert.equal(shader.source.slice(loss.at.start, loss.at.end), suspect);
    loss.particle.forEach((value, k) => assert.ok(value >= BOX[k][0] && value <= BOX[k][1]));
    // Neither the pointer nor the time has a part in it, and so they are left out.
    assert.deepEqual([loss.pointer, loss.time], [null, 0]);
  }
});

test('how long a proof holds is found to within a hundredth', () => {
  // `t` overflows a 32-bit exponential at 88.7 thousand seconds, of which the start may use up one.
  const shader = withFlow('  return p.x + 0.0 * exp(t * 0.001);');
  const attempts = [...proveLongest(shader, (seconds) => premisesFor(shader, 'glsl', { ...SETTING, seconds }))];
  const held = attempts.filter(({ proof }) => proof.holds).map(({ seconds }) => seconds);
  assert.deepEqual(held, [...held].sort((a, b) => a - b));
  assert.ok(held.at(-1)! < 87_722 && held.at(-1)! > 87_722 * 0.98, `${held.at(-1)}`);
  const { suspects: [suspect] } = attempts.findLast(({ proof }) => !proof.holds)!.proof;
  assert.equal(shader.source.slice(suspect.start, suspect.end), 'exp(t * 0.001)');
  const last = attempts.findLast(({ proof }) => !proof.holds)!.seconds;
  assert.ok(last / held.at(-1)! < 1.0101, `${last / held.at(-1)!}`);
  // One that never holds is not tried for long, and one that always does has an end as well.
  const [never, always] = [withFlow('  return sqrt(p.x);'), withFlow('  return p.x;')].map((each) => [...proveLongest(each, (seconds) => premisesFor(each, 'glsl', { ...SETTING, seconds }))]);
  assert.equal(never.length, 1);
  assert.ok(always.every(({ proof }) => proof.holds) && always.length < 14);
});

test('real particles are held against the limits, and what is past them is counted', () => {
  const shader = compileField('glsl');
  const { ranges, proof } = proofOf(shader, 'glsl');
  const random = mulberry32(6);
  const state = Float32Array.from({ length: 16 }, () => random());
  const uniforms = uniformsFor('glsl', { time: 500, dt: 1 / 60, aspect: 1.6, frame: 30, count: 4096, pointer: { x: 0.4, y: 0.6, strength: 0.8, vx: 1, vy: -2 } });
  const look = createCheck(shader, ranges, proof.rows);
  const seen = look(state, [7, 300, 2, 4095], uniforms);
  assert.deepEqual([seen.outside, seen.lost, seen.particles], [0, 0, 4]);
  assert.ok(seen.checked > 30_000);
  const row = proof.rows.findIndex(({ start }) => shader.source.startsWith('float age = a_state.z', start));
  const ages = [2, 6, 10, 14].map((at) => state[at]);
  assert.deepEqual([...seen.last.subarray(row * 16, row * 16 + 4)], ages);
  assert.deepEqual([seen.low[row * 4], seen.high[row * 4]], [Math.min(...ages), Math.max(...ages)]);

  // A particle that has no place any more is counted, and spoils nothing.
  const after = look(new Float32Array([NaN, 0.5, 0.5, 0.5, 0.1, 0.2, 0.3, 0.4]), [1, 2], uniforms);
  assert.deepEqual([after.lost, after.outside], [1, 0]);
  assert.deepEqual([after.low[row * 4], after.high[row * 4]], [Math.min(...ages, Math.fround(0.3)), Math.max(...ages, Math.fround(0.3))]);

  // Where a number is lost on the way, the others still count.
  const broken = withFlow('  return sqrt(p.x);');
  const [open] = [proofOf(broken, 'glsl')];
  const watched = createCheck(broken, open.ranges, open.proof.rows)(new Float32Array([0.2, 0.5, 0.5, 0.5, 0.8, 0.5, 0.5, 0.5]), [1, 2], uniforms);
  const root = open.proof.rows.findIndex(({ start }) => broken.source.startsWith('return sqrt', start));
  assert.ok(watched.low[root * 4] > 0.9 && watched.high[root * 4] < 1.1, `${watched.low[root * 4]}`);

  // With one limit drawn too tightly, it shows.
  const [node, [age]] = [...ranges.of].find(([each]) => each.op === 'set' && each.start === proof.rows[row].start)!;
  const tight = { ...ranges, of: new Map([...ranges.of, [node, [{ ...age, high: Math.min(...ages) }]]]) };
  assert.equal(createCheck(shader, tight, proof.rows)(state, [7, 300, 2, 4095], uniforms).outside, 3);
});
