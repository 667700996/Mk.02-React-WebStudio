/**
 * What a visitor's GLSL may say beyond the site's own shaders. Random programs are written twice, as GLSL and as JavaScript that never
 * met the compiler, and every engine has to come to what the JavaScript comes to. What has laws is held to them, and what has few enough
 * values is tried with all of them.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { compileFragment, invocationFor } from '../../src/lib/shader/fragment.ts';
import { interpret } from '../../src/lib/shader/interpret.ts';
import type { Statement, WiderStatement } from '../../src/lib/shader/ir.ts';
import { compileGlsl } from '../../src/lib/shader/glsl.ts';
import { LIBRARY } from '../../src/lib/shader/library.ts';
import { quicken } from '../../src/lib/shader/quick.ts';
import { compileWgsl } from '../../src/lib/shader/wgsl.ts';
import { randomProgram } from '../support/programs.ts';
import { forAll, gen, mulberry32 } from '../support/property.ts';
import { LANGUAGE, RECORDED_LANGUAGE } from '../support/visitors.ts';
import { apart, colourOf, inFull, inPairs, MOMENT } from '../support/wide.ts';

const HEAD = 'uniform vec2 u_resolution; uniform float u_time; out vec4 colour;\n';

const inMain = (body: string, above = '') => `${HEAD}${above}\nvoid main() { ${body} }`;
/** What a shader gives out at one pixel, by both engines, which have to agree. */
function colour(source: string, x = 3, y = 2): number[] {
  const fragment = compileFragment(source);
  const given = invocationFor(fragment, MOMENT, x, y);
  const found = Object.values(interpret(fragment, given).outputs)[0];
  assert.deepEqual([...quicken(fragment)(given).colour], [...found]);
  return [...found];
}
const inBody = (body: string, above = '') => colour(inMain(body, above));
const f32 = (...values: number[]) => values.map(Math.fround);

/** The loops of a text in the order in which they begin. */
const loopsIn = (statements: readonly Statement[]): Array<Extract<WiderStatement, { op: 'loop' }>> =>
  (statements as Array<Statement | WiderStatement>).flatMap((each) => (each.op === 'loop' ? [each, ...loopsIn(each.body)] : each.op === 'if' ? [...loopsIn(each.then), ...loopsIn(each.otherwise)] : []));

test('a shader with all of it has the pixels that two GPUs gave', () => {
  const fragment = compileFragment(LANGUAGE);
  for (const [gpu, { width, height, pixels }] of Object.entries(RECORDED_LANGUAGE)) {
    for (const [x, y, ...rgb] of pixels) {
      const { target } = interpret(fragment, invocationFor(fragment, { ...MOMENT, width, height }, x, y)).outputs;
      rgb.forEach((value, i) => assert.ok(Math.abs(value - target[i]) < 1e-6, `${gpu}, pixel ${x}, ${y}: ${target[i]}, not ${value}`));
    }
  }
});

test('random programs do what the same programs do in JavaScript', () => {
  forAll(gen.int(1, 2 ** 31), (seed) => {
    const { source, run } = randomProgram(mulberry32(seed));
    for (const [x, y] of [[0, 0], [5, 2], [31, 17]]) assert.deepEqual(colour(source, x, y).map((v) => v + 0), run(x, y).map((v) => v + 0), `${source}\nat ${x}, ${y}`);
  }, { runs: 400 });
});

test('no loop runs more often than was said beforehand', () => {
  let exact = 0;
  forAll(gen.int(1, 2 ** 31), (seed) => {
    const most: number[] = [];
    const { source, run } = randomProgram(mulberry32(seed), (loop, times) => { most[loop] = Math.max(most[loop] ?? 0, times); });
    for (let i = 0; i < 6; i++) run(i * 7, i * 5);
    const said = loopsIn(compileFragment(source).entry.body).map(({ rounds }) => rounds);
    most.forEach((times, loop) => { assert.ok(times <= said[loop], `loop ${loop}: ${times} rounds, not ${said[loop]}\n${source}`); if (times === said[loop]) exact += 1; });
  }, { runs: 200 });
  assert.ok(exact > 50, `said too much everywhere: only ${exact} loops ran as often as they may`);
});

test('in pairs of floats, they do what they do in 64 bits', () => {
  forAll(gen.int(1, 2 ** 31), (seed) => {
    const { source } = randomProgram(mulberry32(seed));
    const fragment = compileFragment(source);
    const off = apart(inPairs(fragment)(5, 2), colourOf(inFull(fragment, 5, 2)));
    assert.ok(off < 1e-6, `${off}\n${source}`);
  }, { runs: 60 });
});

test('a loop may count in any way that the text alone can follow', () => {
  const cases: Array<[body: string, rounds: number, x: number]> = [
    ['while (true) { colour.x++; if (colour.x > 3.0) break; }', -1, 0],
    ['int i = 0; while (i < 5) { i++; colour.x += 1.0; }', 5, 5],
    ['int i = 9; do { i++; colour.x += 1.0; } while (i < 5);', 1, 1],
    ['do colour.x += 1.0; while (false);', 1, 1],
    ['do { if (colour.x > 1.0) continue; colour.x += 1.0; } while (false);', 1, 1],
    ['int n = 0; for (;;) { n++; if (n > 7) break; colour.x += 1.0; }', 8, 7],
    ['for (int i = 0, j = 10; i < j; i++, j--) colour.x = float(i + j);', 5, 10],
    ['for (int i = 0; i < 9; i++) { i += 2; colour.x += 1.0; }', 3, 3],
    ['for (int i = 64; i > 0; i /= 2) colour.x += 1.0;', 7, 7],
    ['for (float x = 0.0; x < 1.0; x += 0.25) colour.x += x;', 4, 1.5],
    ['int i; for (i = 0; i < 8 && colour.x < 3.0; i++) colour.x += 1.0;', 8, 3],
    ['ivec2 at = ivec2(0, 8); while (at.x < at.y) { at.x++; colour.x += 1.0; }', 8, 8],
    ['for (int i = 0; i < 4; i++) { if (u_time > 0.0) continue; colour.x = 9.0; }', 4, 0],
    ['int i = 0; while (i < 6) { if (u_time > 99.0) { i += 3; } else i += 2; colour.x += 1.0; }', -1, 0],
    // A call may change the counter before it is compared.
    ['int i = 0; while (none(i) && i < 5) { i++; }', -1, 0],
    ['int i = 0; while (none(i), i < 5) { i++; }', -1, 0],
    ['for (int i = 0; i < 1024; i++) colour.x = float(i);', 1024, 1023],
  ];
  for (const [body, rounds, x] of cases) {
    if (rounds < 0) assert.throws(() => compileFragment(inMain(body, 'bool none(inout int i) { i = 0; return true; }')), /^ShaderError: 3:\d+ Nobody can say/, body);
    else {
      assert.equal(inBody(body)[0], x, body);
      assert.deepEqual(loopsIn(compileFragment(inMain(body)).entry.body).map((loop) => loop.rounds), [rounds], body);
    }
  }
});

test('commas work from left to right, and give the last', () => {
  assert.deepEqual(inBody('float a = 1.0, b = 2.0; a = b + 1.0, b = a * 2.0; colour = vec4(a, b, (a, b, 7.0), (a, b) > 5.0 ? (b, 1.0) : 0.0);'), [3, 6, 7, 1]);
  assert.deepEqual(inBody('int i = 3; colour = vec4(1.0, 2.0, 3.0, 4.0); colour.x = colour[i, 2]; twice(colour.y), twice(colour.y); return;', 'void twice(inout float x) { x *= 2.0; }'), [3, 8, 3, 4]);
  assert.deepEqual(inBody('float n = 0.0; float a = (next(n), next(n), n); if (next(n), n > 2.5) colour = vec4(a, n, 0.0, 0.0);', 'float next(inout float n) { n += 1.0; return n; }'), [2, 3, 0, 0]);
});

test('a comma keeps what its first parts do, and gives whole vectors', () => {
  const source = inMain('vec2 at = vec2(0.25, 0.5); float one = (bump(at), at.x); vec2 both = (bump(at), at.yx, at); colour = vec4(one, both, (vec3(7.0), vec3(1.0, 2.0, 3.0)).z);', 'float bump(inout vec2 v) { v += 1.0; return v.x; }');
  assert.deepEqual(colour(source), [1.25, 2.25, 2.5, 3]);
  assert.deepEqual(inPairs(compileFragment(source))(3, 2), [1.25, 2.25, 2.5, 3]);
});

test('whole numbers are counted by tens, eights and sixteens', () => {
  forAll(gen.int(0, 2 ** 31 - 1), (value) => {
    const texts = [String(value), `0${value.toString(8)}`, `00${value.toString(8)}`, `0x${value.toString(16)}`, `0X${value.toString(16).toUpperCase()}`];
    for (const text of texts) assert.deepEqual(inBody(`int a = ${text}; uint b = ${text}u; colour = vec4(a & 65535, a >> 16, b & 65535u, b >> 16u);`), [value & 65535, value >> 16, value & 65535, value >> 16], text);
  }, { runs: 60 });
  assert.deepEqual(inBody('colour = vec4(0xffffffffu >> 28, 037777777777u >> 30, 0xFFFFFFFF, 0);'), [15, 3, -1, 0]);
  assert.throws(() => compileFragment(inMain('colour = vec4(float(0189));')), /^ShaderError: 3:35 0189 begins with 0, so it counts by eights, and then there is no 8 and no 9$/);
  // The site's own front ends read the same, and WGSL has no such numbers.
  const { entry } = compileGlsl('in vec4 a_state; out vec4 v_state; void main() { v_state = a_state + vec4(float(017), float(0x1F), 0.0, 1.0); }');
  assert.deepEqual(JSON.stringify(entry.body).match(/"value":\[(?:15|31)\]/g), ['"value":[15]', '"value":[31]']);
  assert.throws(() => compileWgsl('@fragment fn main() -> @location(0) vec4f { return vec4f(f32(017), 0.0, 0.0, 1.0); }'), /in WGSL no whole number begins with 0/);
});

test('modf takes a number apart, and both parts together are the number', () => {
  forAll(gen.int(0, 2 ** 31), (seed) => {
    const random = mulberry32(seed);
    const [a, b] = f32((random() - 0.5) * 2 ** Math.floor(random() * 30), (random() - 0.5) * 9);
    const spelt = (v: number) => { const text = String(v); return /[.e]/.test(text) ? text : `${text}.0`; };
    const [fa, fb, wa, wb] = inBody(`vec2 whole; vec2 part = modf(vec2(${spelt(a)}, ${spelt(b)}), whole); colour = vec4(part, whole);`);
    assert.deepEqual([fa + wa, fb + wb], [a, b]);
    assert.deepEqual([wa, wb], [Math.trunc(a), Math.trunc(b)]);
  }, { runs: 100 });
  assert.deepEqual(inBody('vec3 v = vec3(0.0); modf(2.75, v.y); colour = vec4(v, modf(-1.25, v.x));'), [0, 2, 0, -0.25]);
});

const run = (name: string, ...args: number[][]) => LIBRARY[name][0].run(...args);
const bytes = new DataView(new ArrayBuffer(4));

test('every half comes back from a float as itself', () => {
  for (let bits = 0; bits < 65536; bits++) {
    const [value, other] = run('unpackHalf2x16', [(bits << 16 | 0x3c00) >>> 0]).toReversed();
    assert.equal(other, 1);
    // By the definition: 1 sign, 5 bits of power, 10 of the rest.
    const [sign, power, rest] = [bits >> 15, (bits >> 10) & 31, bits & 1023];
    const meant = (sign ? -1 : 1) * (power === 31 ? (rest ? NaN : Infinity) : Number(`${power ? 1024 + rest : rest}e0`) * 2 ** (Math.max(power, 1) - 25));
    assert.ok(Object.is(value, meant), `${bits}: ${value}, not ${meant}`);
    if (!Number.isNaN(value)) assert.equal(run('packHalf2x16', [value, 1])[0], (bits | 0x3c000000) >>> 0);
  }
});

test('a float goes to the nearest half, and to the even one from the middle', () => {
  const halves = Array.from({ length: 0x7c00 }, (_, bits) => run('unpackHalf2x16', [bits])[0]);
  const pack = (x: number) => run('packHalf2x16', [x, 0])[0];
  for (let bits = 0; bits < halves.length - 1; bits++) {
    const middle = (halves[bits] + halves[bits + 1]) / 2;
    assert.equal(pack(middle), bits % 2 ? bits + 1 : bits);
    bytes.setFloat32(0, middle);
    for (const [by, to] of [[-1, bits], [1, bits + 1]]) {
      const beside = new DataView(new ArrayBuffer(4));
      beside.setUint32(0, bytes.getUint32(0) + by);
      assert.equal(pack(beside.getFloat32(0)), to);
      assert.equal(pack(-beside.getFloat32(0)), to | 0x8000);
    }
  }
  assert.deepEqual([65519.99, 65520, 1e30, Infinity, NaN].map((x) => pack(Math.fround(x))), [0x7bff, 0x7c00, 0x7c00, 0x7c00, 0x7e00]);
});

test('numbers in 16 bits without a sign and with one', () => {
  for (let bits = 0; bits < 65536; bits++) {
    bytes.setUint16(0, bits);
    const both = ((bits << 16) | bits) >>> 0;
    for (const [name, value] of [['Unorm', bits / 65535], ['Snorm', Math.max(bytes.getInt16(0) / 32767, -1)]] as const) {
      const found = run(`unpack${name}2x16`, [both]);
      assert.deepEqual(found, f32(value, value));
      // −1 has two spellings, and is written with the smaller number.
      const back = name === 'Snorm' && bits === 0x8000 ? 0x8001 : bits;
      assert.equal(run(`pack${name}2x16`, found)[0], ((back << 16) | back) >>> 0);
    }
  }
  assert.deepEqual(run('packUnorm2x16', [-3, 7]), [0xffff0000]);
  assert.deepEqual(run('packSnorm2x16', [-3, 7]), [0x7fff8001]);
});

test('matrices of any shape keep the laws', () => {
  // Small whole numbers: then every sum is exact, and both sides have to be equal to the last bit.
  forAll(gen.int(1, 2 ** 31), (seed) => {
    const random = mulberry32(seed);
    const [k, l, m, n] = Array.from({ length: 4 }, () => 2 + Math.floor(random() * 3));
    const list = (size: number) => Array.from({ length: size }, () => `${Math.floor(random() * 15) - 7}.0`).join(', ');
    const mat = (columns: number, rows: number) => `mat${columns}x${rows}`;
    const laws = [
      '(A * B) * C == A * (B * C)', 'transpose(A * B) == transpose(B) * transpose(A)', 'transpose(transpose(A)) == A', 'A * (B * v) == (A * B) * v',
      'v * B2 == transpose(B2) * v', 'outerProduct(u, v) == transpose(outerProduct(v, u))', 'outerProduct(u, v) * v == u * dot(v, v)', `A * mat${l}(1.0) == A`,
      `${mat(4, 4)}(A)[0].xy == A[0].xy && ${mat(l, k)}(${mat(4, 4)}(A)) == A`, 'A + A == A * 2.0 && A - A == A * 0.0', 'matrixCompMult(A, A)[1] == A[1] * A[1]',
    ];
    const head = `${mat(l, k)} A = ${mat(l, k)}(${list(k * l)}); ${mat(m, l)} B = ${mat(m, l)}(${list(l * m)}); ${mat(n, m)} C = ${mat(n, m)}(${list(m * n)}); ${mat(n, m)} B2 = C; vec${m} v = vec${m}(${list(m)}); vec${k} u = vec${k}(${list(k)});`;
    for (const law of laws) assert.equal(inBody(`${head} colour.x = ${law} ? 1.0 : 2.0;`)[0], 1, `${head} ${law}`);
  }, { runs: 60 });
  assert.deepEqual(inBody('mat3x2 m = mat3x2(1.0, 2.0, 3.0, 4.0, 5.0, 6.0); m[1].y = 9.0; int k = int(u_time); m[k - 1] += m[0]; colour = vec4(m[1], m[2]);'), [3, 9, 6, 8]);
});

test('what has no such shape is refused in words', () => {
  const cases: Array<[body: string, why: string]> = [
    ['mat2x3 m = mat2x3(1.0); m = m * m;', 'mat2x3 * mat2x3 has no meaning'],
    ['colour.x = determinant(mat3x2(1.0));', 'determinant does not take (mat3x2)'],
    ['mat2x3 m = inverse(mat2x3(1.0));', 'inverse does not take (mat2x3)'],
    ['mat2x3 m = mat3x2(1.0);', 'm is mat2x3, its value mat3x2'],
    ['float a; colour.x = modf(vec2(1.0), a);', 'modf does not take (vec2, float)'],
    ['uint a = packHalf2x16(1.0);', 'packHalf2x16 does not take (float)'],
    ['float a = 1.0; float b = a++;', 'A variable is changed in a statement of its own here, and not on the way to a value'],
    ['float a; float b = a = 1.0;', 'A variable is changed in a statement of its own here, and not on the way to a value'],
    ['colour.x = (none(), 1.0);', 'This gives nothing back, and GLSL wants a value on both sides of a comma'],
  ];
  for (const [body, why] of cases) assert.throws(() => compileFragment(inMain(body, 'void none() { }')), (error: Error) => error.message.endsWith(` ${why}`) || assert.fail(`${body}: ${error.message}`));
});

test('whatever goes too deep is refused with its line', () => {
  const deep: Record<string, string> = {
    brackets: `colour.x = ${'('.repeat(6000)}1.0${')'.repeat(6000)};`,
    signs: `colour.x = ${'- '.repeat(6000)}1.0;`,
    'a sum': `colour.x = 1.0${' + 1.0'.repeat(6000)};`,
    choices: `colour.x = ${'true ? 1.0 : '.repeat(2500)}1.0;`,
    blocks: `${'{'.repeat(6000)}${'}'.repeat(6000)}`,
    'else if': `${'if (false) ; else '.repeat(2000)};`,
    calls: `colour.x = ${'sin('.repeat(6000)}1.0${')'.repeat(6000)};`,
  };
  for (const [what, body] of Object.entries(deep)) assert.throws(() => compileFragment(inMain(body)), /^ShaderError: 3:\d+ More than 400 parts stand within each other here/, what);
  assert.throws(() => compileFragment(`${HEAD}#if ${'('.repeat(6000)}1${')'.repeat(6000)}\n#endif\nvoid main() { }`), /^ShaderError: 2:1 More than 400/);
  assert.throws(() => compileFragment(`${HEAD}${Array.from({ length: 900 }, (_, i) => `#define A${i} A${i + 1}`).join('\n')}\nvoid main() { colour.x = A0; }`), /^ShaderError: 902:26 More than 400/);
  // And what is just allowed goes through every engine.
  assert.equal(inBody(`colour.x = ${'('.repeat(390)}1.0${' + 1.0)'.repeat(390)};`)[0], 391);
});
