/**
 * Closer than 32 bits. The shader in pairs is read back by the site's own compiler and run with the
 * rounding of a GPU. It has to come to what the shader as it was written comes to in 64 bits, for
 * whatever a visitor may paste, and at places that floats cannot tell apart.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { compileFragment, invocationFor, type Moment } from '../src/lib/shader/fragment.ts';
import { interpret } from '../src/lib/shader/interpret.ts';
import type { Fragment } from '../src/lib/shader/ir.ts';
import { pairOf, spelt } from '../src/lib/shader/pairs.ts';
import { quicken } from '../src/lib/shader/quick.ts';
import { rounded, unrounded } from '../src/lib/shader/rounding.ts';
import { widen } from '../src/lib/shader/widen.ts';
import { busiest } from '../src/lib/trace/busiest.ts';
import { digitsOf, lossesOf, MOST } from '../src/lib/trace/digits.ts';
import { underLoupe } from '../src/lib/trace/lens.ts';
import { around, closer, CLOSEST, invocationThrough, onTheWay, pictured, placeOf, placesIn, seenAt, uniformsOf, WHOLE, type Part } from '../src/lib/trace/loupe.ts';
import { SAMPLES } from '../src/lib/trace/samples.ts';
import { forAll, gen, mulberry32 } from './support/property.ts';
import { randomShader } from './support/shaders.ts';
import { EVERYTHING } from './support/visitors.ts';

const HEAD = 'uniform vec2 u_resolution; uniform float u_time; out vec4 colour;\n';
const MOMENT: Moment = { width: 200, height: 150, time: 3.7, frame: 3, pointer: { x: 90, y: 60 } };
const TYPES = { f32: ['float', 'vec'], i32: ['int', 'ivec'], u32: ['uint', 'uvec'], bool: ['bool', 'bvec'] } as const;

/** The widened shader, as a function from a pixel under the loupe to its colour. */
function inPairs(fragment: Fragment, part = WHOLE) {
  const { middle, step: [scale, across, up] } = uniformsOf(part, MOMENT.width, MOMENT.height);
  const at = (i: number, letter: string, half: number) => `w_add(${pairOf(middle[i] + middle[i + 1])}, w_times(gl_FragCoord.${letter} - ${spelt(half)}, ${spelt(scale)}))`;
  const ways = `vec2 w_across() { return ${at(0, 'x', across)}; }\nvec2 w_up() { return ${at(2, 'y', up)}; }`;
  const wide = widen(fragment, invocationFor(fragment, MOMENT, 0, 0), ways);

  const uniforms = fragment.uniforms.map(({ name, type: { scalar, size } }) => `uniform ${size > 1 ? TYPES[scalar][1] + size : TYPES[scalar][0]} ${name};`);
  const text = (shown: string) => `${uniforms.join('\n')}\nout vec4 colour;\nconst uint w_nil = 0u;\n${wide}\nvoid main() { vec2 r, g, b, a; wide_main(r, g, b, a); colour = vec4(${shown}); }`;
  const halves = ['r, g', 'b, a'].map((shown) => compileFragment(text(shown), true)).map((each) => [each, quicken(each)] as const);
  return (x: number, y: number) => {
    const found = halves.flatMap(([each, run]) => [...run(invocationFor(each, MOMENT, x, y)).colour]);
    return [0, 2, 4, 6].map((i) => found[i] + found[i + 1]);
  };
}
/** The same in 64 bits, as the interpreter has it. */
const inFull = (fragment: Fragment, x: number, y: number, part = WHOLE) => unrounded(() => interpret(fragment, invocationThrough(fragment, MOMENT, part, [x, y], true)));
const colourOf = ({ outputs }: ReturnType<typeof inFull>) => Object.values(outputs)[0] as number[];
/** How far two colours are apart, for their size. */
const apart = (a: readonly number[], b: readonly number[]) => Math.max(...a.map((v, i) => (Object.is(v, b[i]) || v === b[i] ? 0 : Math.abs(v - b[i]) / (1e-3 + Math.abs(b[i])))));

const nearly = (fragment: Fragment, x: number, y: number) => Object.values(interpret(fragment, invocationFor(fragment, MOMENT, x, y)).outputs)[0] as number[];

test('64 bits show the same picture as 32, only more exactly', () => {
  // Or both sides of the comparisons below could be wrong alike.
  // Not so the field, whose noise takes 1 / 7 to be a little more in 32 bits and a little less in 64.
  for (const source of [...SAMPLES.filter(({ name }) => name !== 'The field').map(({ source }) => source), EVERYTHING]) {
    const fragment = compileFragment(source);
    const places = Array.from({ length: 20 }, (_, i) => [(i * 37) % 200, (i * 53) % 150] as const);
    const alike = places.filter(([x, y]) => apart(nearly(fragment, x, y), colourOf(inFull(fragment, x, y))) < 1e-2).length;
    assert.ok(alike >= 12, `${source.slice(0, 40)}: ${alike} of 20`);
  }
});

test('in pairs, every shader comes to what it would in 64 bits', () => {
  for (const source of [...SAMPLES.map(({ source }) => source), EVERYTHING]) {
    const fragment = compileFragment(source);
    const wide = inPairs(fragment);
    for (let i = 0; i < 12; i++) {
      const [x, y] = [(i * 37) % 200, (i * 53) % 150];
      const off = apart(wide(x, y), colourOf(inFull(fragment, x, y)));
      assert.ok(off < 1e-9, `${source.slice(0, 40)} at ${x}, ${y}: ${off}`);
    }
  }
});

test('and at places that floats cannot tell apart', () => {
  const fragment = compileFragment(SAMPLES.find(({ name }) => name === 'The coast')!.source);
  // Sixteen million times closer, where it takes some 200 rounds to leave the shore.
  const part = closer({ x: 0.51651853499, y: 0.67481123858, scale: 1 }, 2 ** 24);
  const wide = inPairs(fragment, part);
  let [near, far] = [0, 0];
  for (let i = 0; i < 40; i++) {
    const [x, y] = [(i * 37) % 200, (i * 53) % 150];
    const meant = colourOf(inFull(fragment, x, y, part));
    const plain = Object.values(interpret(fragment, invocationThrough(fragment, MOMENT, part, [x, y], false)).outputs)[0] as number[];
    if (apart(wide(x, y), meant) < 1e-3) near++;
    if (apart(plain, meant) > 1e-3) far++;
  }
  // Two hundred rounds of chaos may still move a pixel in the thick of it.
  assert.ok(near >= 36, `48 bits are right at ${near} of 40 pixels`);
  assert.ok(far >= 30, `32 bits are wrong at ${far} of 40 pixels only, so this proves little`);
});

test('so does any program', () => {
  forAll(gen.int(1, 2 ** 31), (seed) => {
    const { glsl } = randomShader(mulberry32(seed));
    const source = glsl
      .replace('in vec4 a_state;\n', '#define a_state (gl_FragCoord * vec4(0.013, 0.021, 1.0, 1.0))\n#define u_scale 1.75\n#define u_offset vec3(0.5, -1.25, 3.0)\n#define u_seed 77u\n')
      .replace(/uniform \w+ u_(?:scale|offset|seed);\n/g, '');
    const fragment = compileFragment(source);
    const wide = inPairs(fragment);
    for (const [x, y] of [[3, 5], [90, 70]]) {
      const full = inFull(fragment, x, y);
      // Two floats reach no further than one, up or down.
      const { values, nodes } = full.trace;
      if (values.some((each, i) => 'type' in nodes[i] && (nodes[i] as { type: { scalar: string } }).type.scalar === 'f32' && each.some((v) => !(v === 0 || (Math.abs(v) > 1e-18 && Math.abs(v) < 1e18))))) continue;
      const off = apart(wide(x, y), colourOf(full));
      assert.ok(off < 1e-6, `${x}, ${y}: ${off}`);
    }
  }, { runs: 150 });
});

test('what is whole in 32 bits stays whole in 48', () => {
  const fragment = compileFragment(`${HEAD}void main() { float n = floor(gl_FragCoord.x); colour = vec4(floor(pow(10.0, mod(n, 9.0))), floor(sqrt(n * n)), floor(exp2(mod(n, 20.0))), floor(log2(exp2(mod(n, 20.0)))) + 100.0 * floor(n * 7.0 / 7.0) + 0.25 * mod(6.0 * n, 3.0)); }`);
  const wide = inPairs(fragment);
  for (let n = 0; n < 200; n++) assert.deepEqual(wide(n, 0), [10 ** (n % 9), n, 2 ** (n % 20), (n % 20) + 100 * n]);
});

test('what a function hands back, and what is decided on the way, survives being taken apart', () => {
  const cases = [
    'void f(float a, out float b) { if (a > 20.0) return; b = a; } void main() { float c = 5.0; f(gl_FragCoord.x, c); colour = vec4(c, 0.0, 0.0, 1.0); }',
    'float f(float a) { float sum = 0.0; for (int i = 0; i < 4; i++) { if (i == 2) continue; sum += a; if (sum > 60.0) return -1.0; } return sum; } void main() { colour = vec4(f(gl_FragCoord.x), f(f(gl_FragCoord.y)), 0.0, 1.0); }',
    'bool seen(inout float n) { n += 1.0; return n > 2.0; } void main() { float n = 0.0; bool a = gl_FragCoord.x > 9.0 && seen(n); bool b = a || seen(n) || seen(n) || seen(n) || seen(n); colour = vec4(n, a, b, 1.0); }',
    'float once(inout vec2 v) { v = v.yx; return v.x; } void main() { vec2 v = gl_FragCoord.xy; float a = v.x - once(v) * v.x; colour = vec4(a, v, 1.0); }',
    'void main() { vec3 v = gl_FragCoord.xyx * 0.1; int k = int(v.x) % 3; v[k] = 7.0; v.zx += v.xy; mat2 m = mat2(v.xy, v.yz); m[1] *= m; colour = vec4(m[0], m[1]); }',
  ];
  for (const body of cases) {
    const fragment = compileFragment(HEAD + body);
    const wide = inPairs(fragment);
    for (const x of [3, 21, 60]) assert.ok(apart(wide(x, 11), colourOf(inFull(fragment, x, 11))) < 1e-11, `${body} at ${x}`);
  }
});

test('the GPU gets both texts with the same way to its pixels', () => {
  const fragment = compileFragment(SAMPLES[0].source);
  const [narrow, wide] = [false, true].map((each) => underLoupe(fragment, MOMENT, each));
  for (const text of [narrow, wide]) for (const name of ['loupe_middle', 'loupe_step', 'overheard_bits']) assert.match(text, new RegExp(name));
  // Only the way to the pixel still knows where the pixel really is.
  assert.equal([...narrow.matchAll(/gl_FragCoord/g)].length, [...underLoupe(compileFragment(`${HEAD}void main() { colour = vec4(1.0); }`), MOMENT, false).matchAll(/gl_FragCoord/g)].length);
  assert.match(wide, /void wide_main\(/);
});

test('a place stays where it is while one comes closer, and the picture has an edge', () => {
  forAll((random) => [random(), random(), random(), 2 ** (1 + Math.floor(random() * 5)), Math.floor(random() * 6)] as const, ([x, across, up, by, times]) => {
    let part: Part = closer(WHOLE, 4, x, 0.5);
    for (let i = 0; i < times; i++) part = closer(part, by, 0.5, 0.5);
    const next = closer(part, by, across, up);
    const seen = (p: Part, share: number) => p.x + (share - 0.5) * p.scale;
    assert.ok(Math.abs(seen(part, across) - seen(next, across)) < 1e-15 + part.scale * 1e-12);
    // Out again, and nothing beyond the rim is ever shown.
    const out = closer(next, 1 / by / 8, across, up);
    for (const p of [next, out]) assert.ok(p.x - p.scale / 2 >= -1e-15 && p.x + p.scale / 2 <= 1 + 1e-15 && p.y - p.scale / 2 >= -1e-15 && p.y + p.scale / 2 <= 1 + 1e-15);
  });
  // What is chosen comes to the middle.
  const part = closer(WHOLE, 16);
  const next = around(part, part.scale / 8, 0.6, 0.3);
  assert.deepEqual([next.x, next.y], Object.values(pictured(part, 0.6, 0.3)));
  const back = seenAt(part, pictured(part, 0.6, 0.3));
  assert.ok(Math.abs(back.x - 0.6) < 1e-12 && Math.abs(back.y - 0.3) < 1e-12);
  // All the way there one place stands still, and each step makes as much larger as the last.
  const steps = [0, 0.25, 0.5, 0.75, 1].map((t) => onTheWay(part, next, t));
  assert.deepEqual([steps[0], steps[4]], [part, next]);
  const still = 0.5 + ((0.6 - 0.5) * part.scale) / (part.scale - next.scale);
  for (const each of steps) assert.ok(Math.abs(pictured(each, still, 0.5).x - pictured(part, still, 0.5).x) < 1e-12);
  for (let i = 1; i < 5; i++) assert.ok(Math.abs(steps[i].scale / steps[i - 1].scale - 8 ** -0.25) < 1e-12);
  assert.ok(Math.abs(onTheWay(part, { ...part, x: 0.4 }, 0.5).x - 0.45) < 1e-12);
  assert.equal(closer(part, 2 ** 60).scale, CLOSEST);
  assert.deepEqual(closer(part, 1 / 1000), WHOLE);
});

test('how many columns 32 bits tell apart is counted, not guessed', () => {
  const part = (scale: number) => ({ x: 0.61, y: 0.5, scale });
  // From 512 to 1024 a float goes in steps of 1 / 16384, and the thousand columns lie 1000 × scale apart.
  assert.deepEqual([1, 2 ** -10, 2 ** -17, 2 ** -20, 2 ** -26].map((scale) => placesIn(part(scale), 1000)), [1000, 1000, 125, 17, 1]);
  const pairs = new Set(Array.from({ length: 1000 }, (_, x) => placeOf(part(CLOSEST), 1000, 800, [x, 0], true)[0]));
  assert.equal(pairs.size, 1000);
  // And 48 bits hold every one of them.
  const unit = 2 ** (10 - 48);
  assert.equal(new Set([...pairs].map((v) => Math.round(v / unit))).size, 1000);
});

/** The two runs of a shader's pixel, laid side by side. */
function losses(source: string, x = 20, y = 11, part = WHOLE) {
  const fragment = compileFragment(source);
  const near = interpret(fragment, invocationThrough(fragment, MOMENT, part, [x, y], false)).trace;
  const exact = inFull(fragment, x, y, part).trace;
  const last = near.steps.findLast((step) => { const each = near.nodes[step]; return each.op === 'set' && each.variable.space === 'output'; })!;
  return { ...lossesOf(near, exact, last, (offset) => source.slice(0, offset).split('\n').length), ends: digitsOf(near.values[last], exact.values[last] ?? []) };
}

test('the line that throws the digits away is named', () => {
  const found = losses(HEAD + 'void main() {\n  float a = sqrt(gl_FragCoord.x);\n  float b = sqrt(gl_FragCoord.x + 0.001);\n  float c = b - a;\n  float d = c * 3.0;\n  colour = vec4(d);\n}');
  assert.equal(found.losses[0].start, (HEAD + 'void main() {\n  float a = sqrt(gl_FragCoord.x);\n  float b = sqrt(gl_FragCoord.x + 0.001);\n  float c = ').length);
  assert.ok(found.losses[0].lost > 3 && found.left < 4, JSON.stringify(found));
  assert.equal(found.parted, null);
  // Beside the way to the colour much may be lost, and it does not matter.
  const beside = losses(HEAD + 'void main() {\n  vec2 v = vec2(sqrt(gl_FragCoord.x + 0.001) - sqrt(gl_FragCoord.x), 0.5);\n  v.y += 1.0;\n  colour = vec4(v.y);\n}');
  assert.deepEqual([beside.losses, beside.left], [[], MOST]);
  // Nor does it if some is lost on the way as well: the third line is to blame, and not the second.
  const text = HEAD + 'void main() {\n  float far = sqrt(gl_FragCoord.x + 0.0001) - sqrt(gl_FragCoord.x);\n  float near = sqrt(gl_FragCoord.x + 0.1) - sqrt(gl_FragCoord.x);\n  vec2 v = vec2(far, near);\n  colour = vec4(v.y);\n}';
  assert.deepEqual(losses(text).losses.map(({ start }) => text.slice(0, start).split('\n').length), [4]);
});

test('all digits that are missing in the end are accounted for', () => {
  const random = mulberry32(8);
  for (const { source } of SAMPLES) {
    for (let i = 0; i < 12; i++) {
      const found = losses(source, 100, 75, closer({ x: random(), y: random(), scale: 1 }, 2 ** Math.floor(random() * 20)));
      const lost = found.losses.reduce((sum, each) => sum + each.lost, 0);
      assert.ok(found.losses.every((each) => each.lost > 0 && each.lost <= MOST + 1e-9));
      // Lines that lose next to nothing are left out, so a little may be missing, and never too much there.
      assert.ok(lost <= MOST - found.left + 1e-9 && lost > MOST - found.left - 2.5, `${lost} of ${MOST - found.left}`);
      if (found.parted === null) assert.equal(found.left, found.ends);
    }
  }
});

test('where the two runs decide differently, that is the end', () => {
  const found = losses(HEAD + 'void main() {\n  float a = 1.0 + 1e-9 * gl_FragCoord.x;\n  float shade = 0.25;\n  if (a > 1.0) shade = 0.75;\n  colour = vec4(shade);\n}');
  assert.ok(found.parted !== null);
  assert.equal((HEAD + 'void main() {\n  float a = 1.0 + 1e-9 * gl_FragCoord.x;\n  float shade = 0.25;\n  ').length, found.parted);
  assert.equal(found.left, 0);
});

test('a number means what the text says, not what a float makes of it', () => {
  const fragment = compileFragment(`${HEAD}#define TENTH 0.1\n#define PI 3.14159265359\n#define HALF(x) (0.5 * x)\nvoid main() { colour = vec4(TENTH, 1.0 / 3.0, HALF(PI), .7e-1); }`);
  assert.deepEqual(colourOf(inFull(fragment, 0, 0)), [0.1, 1 / 3, 0.5 * 3.14159265359, 0.07]);
  const signed = compileFragment(`${HEAD}#define LESS -0.7\nvoid main() { colour = vec4(-0.7, -(-0.1), 1.0 - 0.3, LESS); }`);
  assert.deepEqual(colourOf(inFull(signed, 0, 0)), [-0.7, 0.1, 1 - 0.3, -0.7]);
  assert.ok(apart(inPairs(signed)(0, 0), [-0.7, 0.1, 0.7, -0.7]) < 1e-13);
  // Whatever happens in between, rounding is back afterwards.
  assert.equal(unrounded(() => rounded(0.1)), 0.1);
  assert.throws(() => unrounded(() => { throw new Error('no'); }));
  assert.equal(rounded(0.1), Math.fround(0.1));
});

test('the way down leads to where most is to be seen', () => {
  const [width, height] = [160, 120];
  const colours = new Float32Array(width * height * 4);
  assert.deepEqual(busiest(colours, width, height, 0, 20), null);
  const paint = (left: number, low: number, size: number, shade: (x: number, y: number) => number) => {
    for (let y = low; y < low + size; y++) for (let x = left; x < left + size; x++) colours.fill(shade(x, y), (y * width + x) * 4, (y * width + x) * 4 + 3);
  };
  const near = (found: { x: number; y: number } | null, across: number, up: number) => found !== null && Math.hypot(found.x * width - across, found.y * height - up) < 15;
  // Lines in one place, one lonely edge in another, and noise in a third.
  paint(100, 60, 20, (x) => (x >> 2) & 1);
  paint(60, 20, 10, () => 1);
  assert.ok(near(busiest(colours, width, height, 0, 20), 110, 70));
  paint(40, 60, 20, (x, y) => (x + y) & 1);
  assert.ok(near(busiest(colours, width, height, 0, 20), 110, 70));
  // What lies left of the seam does not count.
  assert.equal(busiest(colours, width, height, 125, 20), null);
});
