import assert from 'node:assert/strict';
import test from 'node:test';
import { flowShader } from '../src/lib/trace/folds.ts';
import { compileFragment, invocationFor } from '../src/lib/shader/fragment.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { interpret, type Trace } from '../src/lib/shader/interpret.ts';
import { ShaderError } from '../src/lib/shader/lexer.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { asPicture } from '../src/lib/trace/flowPicture.ts';
import { enact, EXAMPLES, fromHash, LONGEST, shippedBody, shippedLaw, toHash } from '../src/lib/trace/law.ts';
import { prove } from '../src/lib/trace/prove.ts';
import { createTwin, type Language } from '../src/lib/trace/twin.ts';
import { mulberry32 } from './support/property.ts';

const refusal = (body: string, language: Language = 'wgsl') => {
  try {
    enact(body, language);
  } catch (error) {
    assert.ok(error instanceof ShaderError, String(error));
    return error.message;
  }
  return assert.fail(`accepted: ${body}`);
};

test('a flow written in one language is written in the other, and both move particles alike', async () => {
  for (const { name, body } of EXAMPLES) {
    const law = enact(body, 'wgsl');
    const back = enact(law.body.glsl, 'glsl');
    assert.ok(prove(back.shader.wgsl, law.shader.glsl).proved, `${name} came back changed`);
    // Whole sources, as the GPU gets them.
    assert.ok(prove(compileWgsl(law.source.wgsl), compileGlsl(law.source.glsl)).proved, name);
    assert.ok(!prove(law.shader.wgsl, shippedLaw().shader.glsl).proved, `${name} is no other flow`);

    const random = mulberry32(5);
    const seeds = Array.from({ length: 256 }, random);
    const [one, other] = await Promise.all((['wgsl', 'glsl'] as const).map((language) => createTwin(language, 64, law.shader[language])));
    one.state.set(seeds);
    other.state.set(seeds);
    for (let frame = 1; frame <= 60; frame++) {
      const input = { time: frame / 60, dt: 1 / 60, frame, aspect: 1.6, count: 64, pointer: { x: 0, y: 0, vx: 0, vy: 0, strength: 0 } };
      one.advance(input, 0, 64);
      other.advance(input, 0, 64);
    }
    assert.deepEqual(one.state, other.state, name);
    assert.ok(one.state.every(Number.isFinite), name);
    assert.ok(one.state.some((value, i) => i % 4 < 2 && Math.abs(value - Math.fround(seeds[i])) > 0.01), `${name} stands still`);
  }
});

test('a potential knows its place and the time, and nothing else', () => {
  assert.match(refusal('return sim.time;'), /^1:8 Only p and t/);
  assert.match(refusal('return u_time;', 'glsl'), /^1:8 Only p and t/);
  assert.match(refusal('return curl(p, t).x;'), /^1:8 /);
  assert.match(refusal('return f32(particles[0].x);'), /^1:\d+ particles/);
  assert.match(refusal('particles[0] = vec4f(0.0);\nreturn 0.0;'), /^1:\d+ particles/);
  assert.match(refusal('let a = random2(3u);\nreturn a.x;'), /^1:9 Only snoise/);
});

test('whatever is wrong is said at the place where the visitor wrote it', () => {
  assert.match(refusal('let a = 1.0;\nreturn foo(a);'), /^2:8 Nothing called foo/);
  assert.match(refusal('float a = 1.0;\n  return a +;', 'glsl'), /^2:13 /);
  // The bracket that comes next is not the visitor's, so the message may not speak of it.
  for (const [body, language] of [['return p.x *', 'wgsl'], ['let a = p.x;\nreturn a *', 'wgsl'], ['return p.x * // half\n', 'glsl']] as const) assert.match(refusal(body, language), /Something is missing at the end, after \*$/);
  assert.match(refusal('return p.x'), /^1:11 A ; is missing at the end$/);
  assert.match(refusal('return p;'), /^1:1 /);
  assert.match(refusal('let a = p.x;'), /^1:1 potential must end/);
  assert.match(refusal(''), /^1:1 /);
  assert.match(refusal(`return 0.0; //${'x'.repeat(LONGEST)}`), /Too long/);
});

test('nobody writes past the end of the function', () => {
  assert.match(refusal('return 0.0; } fn other() -> f32 { return 1.0;'), /^1:13 This } closes nothing/);
  assert.match(refusal('if (t > 1.0) { return 0.0;'), /A } is missing/);
  // GLSL joins a line that ends in a backslash to the next, and WGSL ends a line at characters that GLSL does not.
  for (const odd of ['\\', '\u{2028}', '\u{85}', '\v']) assert.match(refusal(`var a = 1.0; // ${odd}\na = 2.0;\nreturn a;`), /not allowed/);
  // Names that one of the languages, or WebGL, will not have.
  for (const name of ['p', 'gl_x', 'a__b', 'webgl_x']) assert.match(refusal(`float ${name} = 1.0;\nreturn 0.0;`, 'glsl'), /declared twice|keeps for itself/);
  assert.match(refusal('let p = 1.0;\nreturn p;'), /declared twice/);
  assert.match(enact('let webgl_x = 1.0;\nlet gl_y = webgl_x;\nreturn gl_y;', 'wgsl').body.glsl, /^float v_x = 1.0;\nfloat v_y = v_x;/);
  for (const body of ['#define x 1\nreturn 0.0;', '/* return 0.0;']) refusal(body, 'glsl');
});

test('a flow travels in a link', () => {
  for (const { body } of EXAMPLES) assert.deepEqual(fromHash(toHash(body, 'wgsl')), { body, language: 'wgsl' });
  assert.equal(enact(shippedBody('glsl'), 'glsl').source.glsl, shippedLaw().source.glsl);
  assert.equal(enact(shippedBody('wgsl'), 'wgsl').source.wgsl, shippedLaw().source.wgsl);
  for (const hash of ['', '#work', '#flow=', '#flow=wgsl.', '#flow=hlsl.return', '#flow=wgsl.%E0%A4%A']) assert.equal(fromHash(hash), null, hash);
});

test('what a flow costs is known before it runs, and a link cannot ask for more', () => {
  const nested = (call: (inner: string) => string, depth: number) => `return ${Array.from({ length: depth }).reduce<string>((inner) => call(inner), 'p.x')};`;
  // The way of an argument that a rule used twice would double the derivative at every level.
  for (const call of [(x: string) => `smoothstep(0.0, 1.0, ${x})`, (x: string) => `mix(${x}, p.y, t)`, (x: string) => `max(${x}, p.y)`, (x: string) => `abs(${x})`]) {
    const text = flowShader(enact(nested(call, 30), 'wgsl').shader.glsl);
    assert.ok(text.length < 100_000, `${text.length} characters`);
  }
  for (const heavy of [`return ${'p.x * '.repeat(450)}p.y;`, `return ${Array(30).fill('snoise(vec3f(p, t))').join(' + ')};`]) assert.match(refusal(heavy), /times the work of the site’s own/);
});

test('a translation may be longer than what was written, and the link holds what was written', () => {
  const law = enact(`let a = ${Array(60).fill('p * 1.5').join(' + ')};\nreturn a.x;`, 'wgsl');
  assert.ok(law.body.glsl.length > law.body.wgsl.length);
  assert.equal(law.written, 'wgsl');
});

test('the dot product of two numbers is GLSL’s alone, and becomes a product', () => {
  assert.match(refusal('return dot(p.x, p.y);'), /dot takes vectors/);
  assert.equal(enact('return 2.0 - dot(p.x + 1.0, p.y);', 'glsl').body.wgsl, 'return 2.0f - ((p.x + 1.0f) * p.y);');
});

test('a flow opened in the other debugger is the same flow, to the last bit', () => {
  // What the first call of curl gave back.
  const velocity = ({ steps, nodes, calls, call, values }: Omit<Trace, 'shader'>) =>
    [...values[steps.find((step) => nodes[step].op === 'return' && calls[call[step]].func.name === 'curl')!]];
  // Sizes that divide without rounding, so both start from the very same place.
  const moment = { width: 64, height: 32, time: 3, frame: 1, pointer: { x: 9, y: 9 } };
  const uniforms = { u_time: [3], u_dt: [1 / 60], u_aspect: [2], u_pointer: [0, 0, 0], u_pointerVelocity: [0, 0], u_frame: [1] };
  const talkative = enact('// Not void main() yet.\nreturn p.x;', 'glsl');
  for (const law of [shippedLaw(), talkative, ...EXAMPLES.map(({ body }) => enact(body, 'wgsl'))]) {
    const picture = compileFragment(asPicture(law.source.glsl));
    for (const [x, y] of [[0, 0], [31, 20], [50, 7]]) {
      const particle = interpret(law.shader.glsl, { uniforms, state: [(x + 0.5) / 64, (y + 0.5) / 32, 0, 0.5] });
      const pixel = interpret(picture, invocationFor(picture, moment, x, y));
      assert.deepEqual(velocity(pixel.trace), velocity(particle.trace), law.body.wgsl);
    }
  }
});
