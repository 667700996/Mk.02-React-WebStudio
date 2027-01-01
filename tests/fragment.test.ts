/**
 * A visitor's shader. What the interpreter makes of one is held against pixels recorded from two GPUs, and what is refused is refused
 * with the reason. The text for the GPU has to be the visitor's own, with one call in it.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { compileFragment, invocationFor } from '../src/lib/shader/fragment.ts';
import { interpret, type TraceNode } from '../src/lib/shader/interpret.ts';
import { preprocess } from '../src/lib/shader/preprocess.ts';
import { explain, lineStarts } from '../src/lib/trace/annotate.ts';
import { NEVER, canOverhear, overhear } from '../src/lib/trace/overhear.ts';
import { typeset } from '../src/lib/trace/listing.ts';
import { SAMPLES } from '../src/lib/trace/samples.ts';
import { fromShaderHash, toShaderHash } from '../src/lib/trace/shaderLink.ts';
import { EVERYTHING, RECORDED } from './support/visitors.ts';

const HEAD = 'uniform vec2 u_resolution; uniform float u_time; out vec4 colour;\n';
const MOMENT = { width: 8, height: 6, time: 2.5, frame: 7, pointer: { x: 3, y: 4 } };
const inMain = (body: string, above = '') => `${HEAD}${above}\nvoid main() { ${body} }`;
const run = (source: string, x = 3, y = 2, moment = MOMENT) => {
  const fragment = compileFragment(source);
  return interpret(fragment, invocationFor(fragment, moment, x, y));
};
/** What a shader's main gives out at one pixel. */
const colour = (body: string, above = '', x = 3, y = 2) => [...run(inMain(body, above), x, y).outputs.target];
const f32 = (...values: number[]) => values.map(Math.fround);

test('a shader that uses all there is has the pixels that two GPUs gave', () => {
  for (const [gpu, { width, height, pixels }] of Object.entries(RECORDED)) {
    for (const [x, y, ...rgb] of pixels) {
      const { target } = run(EVERYTHING, x, y, { width, height, time: 2.5, frame: 7, pointer: { x: 0.4 * width, y: 0.6 * height } }).outputs;
      rgb.forEach((value, i) => assert.ok(Math.abs(value - target[i]) < 2e-5, `${gpu}, pixel ${x}, ${y}: ${target[i]}, not ${value}`));
    }
  }
});

test('loops go round as often as they say, and can be left', () => {
  assert.deepEqual(colour('float n = 0.0; for (int i = 0; i < 5; i++) n += 1.0; colour = vec4(n);'), [5, 5, 5, 5]);
  assert.equal(colour('float n = 0.0; for (int i = 0; i < 5; i++) { if (i == 3) break; n += 1.0; } colour = vec4(n);')[0], 3);
  assert.equal(colour('float n = 0.0; for (int i = 0; i < 5; i++) { if (i == 3) continue; n += float(i); } colour = vec4(n);')[0], 7);
  assert.equal(colour('float n = 0.0; for (int i = 0; i < 4; i++) for (int j = i; j < 4; j++) n++; colour = vec4(n);'.replace('int j = i', 'int j = 0'))[0], 16);
  assert.equal(colour('colour = vec4(first(9.0));', 'float first(float over) { for (float i = 8.0; i > 0.0; i -= 2.0) if (i * i < over) return i; return -1.0; }')[0], 2);
  assert.equal(colour('float n = 3.0; n--; --n; int i = 3; i--; colour = vec4(n + float(i));')[0], 3);
  // An inner break leaves the inner loop alone.
  assert.equal(colour('float n = 0.0; for (int i = 0; i < 3; i++) { for (int j = 0; j < 9; j++) { if (j == 2) break; n++; } n += 10.0; } colour = vec4(n);')[0], 36);
});

test('what is handed over comes back only if it says so', () => {
  const above = 'void f(float a, inout float b, out float c) { a += 1.0; b += a; c = a * b; }';
  assert.deepEqual(colour('vec3 v = vec3(1.0, 2.0, 9.0); f(v.x, v.y, v.z); colour = vec4(v, 1.0);', above), [1, 4, 8, 1]);
});

test('matrices are read by columns', () => {
  const m = 'mat2 m = mat2(1.0, 2.0, 3.0, 4.0); vec2 v = vec2(5.0, 6.0);';
  assert.deepEqual(colour(`${m} colour = vec4(m * v, v * m);`), [23, 34, 17, 39]);
  assert.deepEqual(colour(`${m} mat2 n = m * m; colour = vec4(n[0], n[1]);`), [7, 10, 15, 22]);
  assert.deepEqual(colour(`${m} m[1].x = 0.0; mat2 n = transpose(m) + mat2(1.0); colour = vec4(n[0], n[1]);`), [2, 0, 2, 5]);
});

test('operators and functions mean what GLSL says', () => {
  assert.deepEqual(colour('ivec2 a = ivec2(-7, 7) / 2; ivec2 b = ivec2(7, 9) % ivec2(4, 5); colour = vec4(a, b);'), [-3, 3, 3, 4]);
  assert.deepEqual(colour('colour = vec4(vec2(1.0) == vec2(1.0), vec2(1.0) != vec2(1.0, 2.0), all(equal(ivec2(1), ivec2(1, 2))), bool(-0.5));'), [1, 1, 0, 1]);
  assert.deepEqual(colour('colour = vec4(mod(-1.0, 3.0), sign(-2.0), round(2.6), trunc(-2.6));'), [2, -1, 3, -2]);
  assert.deepEqual(colour('vec3 c = cross(vec3(1.0, 0.0, 0.0), vec3(0.0, 1.0, 0.0)); colour = vec4(c, atan(1.0, -1.0));'), f32(0, 0, 1, (3 * Math.PI) / 4));
  assert.deepEqual(colour('float x = u_time > 2.0 ? u_time > 9.0 ? 1.0 : 2.0 : 3.0; colour = vec4(x, vec3(1.0, 2.0, 3.0)[1], vec2(vec3(4.0, 5.0, 6.0)));'), [2, 2, 4, 5]);
  assert.deepEqual(colour('colour = gl_FragCoord;'), [3.5, 2.5, 0.5, 1]);
  assert.deepEqual(colour('bool hit = false; if (!hit) hit = true; uint n = 3U; n %= 2u; colour = vec4(hit, n, -n >> 28, ~2);'), [1, 1, 15, -3]);
  assert.deepEqual(colour('vec4 v = vec4(0.0); for (int i = 0; i < 4; i++) v[i] = float(i); mat2 m = mat2(1.0); for (int i = 0; i < 2; i++) { m[i] *= 2.0; m[i][1 - i] = 5.0; } colour = v + vec4(m[0], m[1]);'), [2, 6, 7, 5]);
  assert.deepEqual(colour('mat2 m = inverse(mat2(2.0, 1.0, 1.0, 1.0)); colour = vec4(m[0], m[1]);'), [1, -1, -1, 2]);
  assert.deepEqual(colour('mat3 m = mat3(mat2(1.0, 2.0, 3.0, 4.0)); colour = vec4(m[1], mat2(m)[1].t + determinant(m));'), [3, 4, 0, 2]);
  assert.deepEqual(colour('colour = vec4(round(-4.5), round(8388609.0), roundEven(2.5), roundEven(-3.5));'), [-5, 8388609, 2, -4]);
  assert.deepEqual(colour('float buffer = 0.0; colour = vec4(isnan(buffer / 0.0 * 0.0), isinf(1.0 / buffer), any(isnan(vec2(1.0))), side(2.0));', 'float side(float x) { if (x > 1.0) return 7.0; else return x; }'), [1, 1, 0, 7]);
});

test('a function may be promised above and written below', () => {
  const above = 'float twice(float); float side(in float x, inout float seen); void idle(vec2, float); float twice(float x) { return x + x; }';
  assert.deepEqual(colour('float seen = 0.0; colour = vec4(side(3.0, seen), seen, twice(2.0), 1.0);', `${above} float side(float x, inout float seen) { seen = x; return twice(twice(x)); }`), [12, 3, 4, 1]);
  assert.deepEqual(colour('colour = vec4(late());', 'float late(void); float late() { return early(2.0, 9.0); }'.replace('float late() {', 'float early(float x, float) { return x; } float late() {')), [2, 2, 2, 2]);
  // What main calls may stand after main.
  const source = `${HEAD}float f(float); float f(float); void main() { for (int i = 0; i < 2; i++) colour += f(1.0); } float f(float x) { return x * 5.0; }`;
  assert.deepEqual([...run(source).outputs.target], [10, 10, 10, 10]);
});

test('macros are replaced where they stand, and keep that place', () => {
  const source = '#define TWICE(x) ((x) + (x))\n#define ONE 1.0\n#ifdef ONE\nTWICE(ONE)\n#else\nno\n#endif';
  const tokens = preprocess(source).filter(({ kind }) => kind !== 'end');
  assert.equal(tokens.map(({ text }) => text).join(''), '((1.0)+(1.0))');
  for (const { start, end } of tokens) assert.ok(start >= source.indexOf('\nTWICE') && end <= source.indexOf('\n#else'), 'a token lies elsewhere');
  // Each stands for two of the last, and the last for nothing.
  const growing = Array.from({ length: 40 }, (_, i) => `#define M${i} ${i ? `M${i - 1} M${i - 1}` : ''}`).join('\n');
  assert.throws(() => preprocess(`${growing}\nM39`), /grow without end/);
  assert.equal(colour('colour = vec4(MIN(3.0, 2.0));', '#define MIN(a, b) ((a) < (b) ? (a) : (b))')[0], 2);
});

test('a condition of the preprocessor is a sum', () => {
  const taken = (condition: string) => preprocess(`#define AA 2\n#define TWICE(x) (x * 2)\n#if ${condition}\nyes\n#endif`).length > 1;
  for (const holds of ['AA > 1', 'AA == 2 && !defined(B)', '1 + 2 * 3 == 7', 'defined AA || 1 / 0', '-AA < 0', 'TWICE(AA) == 4', '__VERSION__ >= 300', '(1 + 2) * 3 == 9', '10 - 3 - 2 == 5']) assert.ok(taken(holds), holds);
  for (const fails of ['AA > 2', 'B', '0', 'defined(B) || AA % 2']) assert.ok(!taken(fails), fails);
  assert.throws(() => taken('AA >'), /cannot be read/);
  // Inside a part that is left out nothing is asked, and nothing of it is taken.
  assert.equal(preprocess('#if 0\n#if FOO(2) >\nno\n#elif FOO(2) >\nno\n#else\nno\n#endif\n#elif 1\nyes\n#else\nno\n#endif').map(({ text }) => text).join(' '), 'yes end of file');
  // A backslash joins two lines, in a macro and in a comment.
  assert.equal(preprocess('#define SUM 1 + \\\n 2\nSUM // and so \\\n no').map(({ text }) => text).join(''), '1+2end of file');
});

test('Shadertoy’s form needs no word about what it is given', () => {
  const { outputs } = run('void mainImage(out vec4 c, in vec2 at) { c = vec4(at / iResolution.xy, iTime, float(iFrame) + iMouse.y); }');
  assert.deepEqual([...outputs.target], f32(3.5 / 8, 2.5 / 6, 2.5, 11));
});

test('every sample compiles, and gives a colour everywhere', () => {
  for (const { name, source } of SAMPLES) {
    for (let i = 0; i < 24; i++) {
      const { target } = run(source, i % 8, i % 6).outputs;
      assert.ok(target.every(Number.isFinite), `${name} at ${i % 8}, ${i % 6}`);
    }
  }
});

test('text that no compiler can read still stands in the listing', () => {
  const text = 'float a = $1; // ?\nvec2 b;';
  assert.equal(typeset(text).map((line) => line.map((piece) => piece.text).join('')).join('\n'), text);
});

test('what cannot be followed is refused, with its line and the reason', () => {
  const cases: Array<[source: string, why: RegExp]> = [
    [inMain('while (true) {}'), /Nobody can say beforehand that this loop ends/],
    [inMain('for (int i = 0; i < int(u_time); i++) {}'), /Nobody can say beforehand/],
    [inMain('for (int i = 0; i < 9; i--) {}'), /in 1,024 rounds at most/],
    [inMain('for (int i = 0; i < 1025; i++) {}'), /in 1,024 rounds at most/],
    [inMain('for (int i = 0; i < 9; i++) i -= 1;'), /Nobody can say beforehand/],
    [inMain('for (int i = 0; i < 9; i++) f(i);', 'void f(inout int i) { i = 0; }'), /Nobody can say beforehand/],
    [inMain('do { int i = 0; i++; } while (u_time > 0.0);'), /3:\d+ Nobody can say beforehand/],
    [inMain('for (int i = 0; i < 900; i++) for (int j = 0; j < 900; j++) colour += 1.0;'), /operations for one pixel/],
    [inMain('break;'), /belongs in a loop/],
    [inMain('', 'float f(float x) { if (x > 1.0) return 1.0; else x = 2.0; }'), /must end by returning/],
    [inMain('discard;'), /none can be discarded/],
    [inMain('colour = vec4(dFdx(u_time));'), /compares a pixel with its neighbours/],
    [inMain('float a[3];'), /Arrays are not followed/],
    [inMain('colour = vec4(vec2(1.0) < vec2(2.0), 0.0, 0.0);'), /compares vectors with functions/],
    [inMain('colour = vec4(1.0, 2.0, 3.0, 4.0)[4];'), /has 4 parts/],
    [inMain('colour = vec4(5.0 % 2.0);'), /Use mod/],
    [inMain('f(1.0);', 'void f(out float a) { a = 1.0; }'), /cannot be written to/],
    ['uniform sampler2D u_picture; out vec4 c; void main() { c = vec4(1.0); }', /no picture/],
    [inMain('gl_FragColor = vec4(1.0);'), /older GLSL\. Set colour in its place/],
    ['void main() { gl_FragColor = vec4(1.0); }', /Write out vec4 colour; above main, and set colour/],
    [inMain('colour = texture2D(colour, gl_FragCoord.xy);'), /Compute a colour in its place/],
    ['void mainImage(out vec4 c, in vec2 p) { c = texture(iChannel0, p / iResolution.xy); }', /iChannel0 stands for a picture.*Compute a colour in its place/],
    ['varying vec2 v_uv; out vec4 c; void main() { c = vec4(1.0); }', /write gl_FragCoord\.xy \/ u_resolution\.xy/],
    ['attribute vec2 a_place; out vec4 c; void main() { c = vec4(1.0); }', /write gl_FragCoord\.xy \/ u_resolution\.xy/],
    [inMain('colour = vec4(f(1.0));', 'float f(float);'), /f is promised here and used, but never written/],
    [inMain('', 'float f(float); vec2 f(float x) { return vec2(x); }'), /f was to return float/],
    [inMain('', 'void f(out float); void f(inout float x) { }'), /f was to be handed its arguments in another way/],
    [inMain('', 'float f(float); float g(float x) { return f(x); } float f(float x) { return g(x); }'), /calls itself on some way/],
    ['uniform float u_speed; out vec4 c; void main() { c = vec4(1.0); }', /Nobody here has a value for u_speed/],
    ['float g; out vec4 c; void main() { c = vec4(1.0); }', /every function can change/],
    ['struct A { float b; }; out vec4 c; void main() { c = vec4(1.0); }', /Structs/],
    ['void main() { }', /Nothing is given out/],
    ['out vec4 c;', /no main function/],
    ['$', /Unexpected character/],
    ['\n#extension GL_EXT_shader_framebuffer_fetch : require\n', /^2:1 This shader cannot do without GL_EXT_shader_framebuffer_fetch, and there are no extensions here$/],
    ['#extension all : enable', /can be told to warn or to disable, not to enable/],
    ['#extension GL_OES_standard_derivatives', /^1:1 Expected an extension and what to do with it, as in #extension GL_OES_standard_derivatives : enable$/],
    ['#version 450 core', /#version 450 core is another language/],
    ['const float A = 1.0;\n#version 300 es', /^2:1 #version has to come before everything else$/],
    ['#error Not for \\\n the web', /^1:1 This shader refuses to be compiled: Not for +the web$/],
    ['#include <noise>', /#include has no other file to read here/],
    ['#import x', /#import is not a directive of GLSL/],
    ['\n'.repeat(20_000), /1,200 lines/],
    [`//${'x'.repeat(50_000)}`, /40,000 letters/],
  ];
  for (const [source, why] of cases) {
    assert.throws(() => compileFragment(source), (error: { message: string; line?: number }) => {
      assert.match(error.message, why, source);
      assert.ok(error.line! >= 1, `no line: ${source}`);
      return true;
    }, source);
  }
});

test('an answer goes through loops, choices and calls, and no further', () => {
  const source = `${HEAD}void main() {
  float a = u_time;
  float idle = 1.0;
  float sum = 0.0;
  for (int i = 0; i < 6; i++) {
    if (sum > a) break;
    sum += 1.0;
    idle += 1.0;
  }
  colour = vec4(sum, idle, 0.0, 1.0);
}`;
  const { trace } = run(source);
  const starts = lineStarts(source);
  const why = explain(trace, starts, source.indexOf('sum += 1.0'), trace.steps.length)!;
  assert.equal(why.text, '3');
  assert.deepEqual(why.used, ['u_time'], 'the time decided how long the loop went on');
  assert.deepEqual(why.unused, ['u_resolution']);
  assert.ok(!why.kept.has(3) && !why.kept.has(8), 'what only idles has no part in it');
  assert.ok([2, 4, 5, 6, 7].every((line) => why.kept.has(line)));
});

test('what decided is a part of the reason, and only while it does', () => {
  const used = (body: string, line: string, above = '') => {
    const source = inMain(body, above);
    const { trace } = run(source);
    return explain(trace, lineStarts(source), source.indexOf(line), trace.steps.length)!.used;
  };
  assert.deepEqual(used('float x = u_time > 1.0 ? 3.0 : 4.0; colour = vec4(x);', 'float x'), ['u_time']);
  assert.deepEqual(used('float x = 0.0; if (u_time > 1.0) { for (int i = 0; i < 3; i++) colour.x += 1.0; x = 2.0; } colour = vec4(x);', 'x = 2.0'), ['u_time']);
  // What a call may have changed rests on what decided whether it did.
  const early = 'void f(inout float a) { if (u_time > 1.0) return; a = 2.0; } bool g(inout float a) { a = 3.0; return true; } void h() { if (u_time > 1.0) return; colour = vec4(1.0); }';
  assert.deepEqual(used('float x = 1.0; f(x); float z = x; colour = vec4(z);', 'float z', early), ['u_time']);
  assert.deepEqual(used('float x = 1.0; bool b = u_time > 9.0 && g(x); float z = x; colour = vec4(z);', 'float z', early), ['u_time']);
  assert.deepEqual(used('float x = 1.0; if (u_time > 9.0 && g(x)) colour.x = 1.0; float z = x; colour = vec4(z);', 'float z', early), ['u_time']);
  assert.deepEqual(used('float x = 1.0; bool b = u_time > 9.0 ? g(x) : false; float z = x; colour = vec4(z);', 'float z', early), ['u_time']);
  assert.deepEqual(used('colour = vec4(0.0); h(); float z = colour.x; colour = vec4(z);', 'float z', early), ['u_time']);
  assert.deepEqual(used('float x = 0.0; for (int i = 0; i < 9; i++) if (float(i) > u_time) break; x = 2.0; colour = vec4(x);', 'x = 2.0'), []);
});

test('a directive that changes nothing is let through, and the GPU never sees it', () => {
  const head = ['#version 300 es', '#extension GL_OES_standard_derivatives : enable', '#extension GL_EXT_frag_depth : require // it is built in', '#extension GL_NV_anything : warn', '#extension all : disable', '#pragma debug(on)', '#', '#line 90'];
  const source = `${head.join('\n')}\n${inMain('colour = vec4(0.5);')}`;
  assert.deepEqual([...run(source).outputs.target], [0.5, 0.5, 0.5, 0.5]);
  const text = overhear(compileFragment(source), null);
  assert.deepEqual(text.match(/#\s*(?:version|extension|pragma|line)\b.*/g), ['#version 300 es', '#line 1']);
  // Its lines are still where the visitor has them.
  assert.equal(text.split('#line 1\n')[1].split('\n').findIndex((line) => line.includes('void main()')), source.split('\n').findIndex((line) => line.includes('void main()')));
  // What is left out asks for nothing.
  assert.ok(compileFragment(`#if 0\n#error no\n#include <x>\n#endif\n${inMain('')}`));
});

test('every kind of line can be overheard', () => {
  const heard = (body: string, op: string, at = 0) => {
    const fragment = compileFragment(inMain(body));
    const { trace } = interpret(fragment, invocationFor(fragment, MOMENT, 3, 2));
    const nodes = [...new Set(trace.steps.map((step) => trace.nodes[step]))].filter((node) => node.op === op);
    return canOverhear(fragment, nodes[at]) && overhear(fragment, nodes[at]).split('void main() { ')[1].split(' }\n')[0];
  };
  assert.equal(heard('float a = 1.0, b = a;', 'set', 1), 'float a = 1.0, b = overhear(a);');
  assert.equal(heard('float a; a = 1.0, a = 2.0;', 'set'), 'float a; a = 1.0, overhear(a), a = 2.0;');
  assert.equal(heard('float a; a = 1.0, a = 2.0;', 'set', 1), 'float a; a = 1.0, a = 2.0, overhear(a);');
  assert.equal(heard('colour.x++;', 'set'), 'colour.x++, overhear(colour);');
  assert.equal(heard('int i = 0; do i++; while (i < 3);', 'loop'), 'int i = 0; do i++; while (overhear(i), i < 3);');
  assert.equal(heard('int i; for (i = 0; ; i++) { if (i > 3) break; }', 'loop'), 'int i; for (i = 0; overhear(i), true; i++) { if (i > 3) break; }');
  assert.equal(heard('while (u_time < 0.0, false) ;', 'loop'), 'while (overhear((u_time < 0.0, false))) ;');
  assert.equal(heard('if (u_time < 0.0, true) ;', 'if'), 'if (overhear((u_time < 0.0, true))) ;');
  // A macro that stands for two lines has a place for neither.
  const twice = inMain('float a; BOTH;', '#define BOTH a = 1.0, a = 2.0');
  const fragment = compileFragment(twice);
  const { trace } = interpret(fragment, invocationFor(fragment, MOMENT, 3, 2));
  assert.deepEqual(trace.steps.map((step) => canOverhear(fragment, trace.nodes[step])), [true, false]);
});

test('one call is put into the text, and nothing else is changed', () => {
  const source = `#version 300 es
${HEAD}float half_(float x) { return x * 0.5; }
void split(float x, out float y) { y = x; }
void main() {
  float a = 1.0, b = 2.0;
  for (int i = 0; i < 3; i++) if (a < b) a += half_(b);
  colour = vec4(a, b, 0.0, 1.0);
}`;
  const { trace } = run(source);
  const { shader } = trace;
  const nodes = [...new Set(trace.steps.map((step) => trace.nodes[step]))];
  const heard = (node: TraceNode | null) => overhear(shader, node).split('#line 1\n')[1].split('\n#undef main')[0];
  const plain = heard(null);
  assert.ok(!plain.includes('#version') && !plain.includes('out vec4') && plain.includes(' vec4 colour;') && plain.includes('float x, out float y'));
  const put = nodes.map((node) => {
    assert.ok(canOverhear(shader, node));
    const text = heard(node);
    let at = 0;
    while (text[at] === plain[at]) at += 1;
    return text.slice(at, at + 26).replace(/\n/g, ' ');
  });
  for (const call of ['overhear(x * 0.5);', 'overhear(1.0), b', 'overhear(2.0);', ', overhear(a);', 'overhear(i), i < 3;', 'overhear(a < b))', 'overhear(colour);']) {
    assert.ok(put.some((text) => text.includes(call)), `${call} is missing from ${JSON.stringify(put)}`);
  }
  assert.ok(overhear(shader, nodes[0]).includes(`${NEVER}u`));
  // Of a statement out of a macro there is no place in the text.
  const macro = run(inMain('float a = 1.0; MORE colour = vec4(a);', '#define MORE a += 1.0;')).trace;
  const hidden = macro.steps.map((step) => macro.nodes[step]).filter((node) => !canOverhear(macro.shader, node));
  assert.deepEqual(hidden.map((node) => node.op), ['set']);
});

test('a shader travels in a link', () => {
  const source = SAMPLES[3].source + '// 100 % – ok #';
  assert.equal(fromShaderHash(toShaderHash(source)), source);
  assert.equal(fromShaderHash('#flow=glsl.x'), null);
  assert.equal(fromShaderHash('#shader=%E0%A4'), null);
});
