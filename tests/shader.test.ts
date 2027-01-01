import assert from 'node:assert/strict';
import test from 'node:test';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { interpret, type Invocation } from '../src/lib/shader/interpret.ts';
import type { Shader } from '../src/lib/shader/ir.ts';
import { ShaderError, tokenize } from '../src/lib/shader/lexer.ts';
import { connect, generate, imports } from '../src/lib/shader/wasm.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { forAll, mulberry32 } from './support/property.ts';
import { randomShader } from './support/shaders.ts';

const f32 = Math.fround;

/** A GLSL shader around one expression of `s` (the particle) and `k` (a uint, the index). */
const glsl = (expression: string) => `in vec4 a_state; out vec4 v_state;
void main() { vec4 s = a_state; uint k = uint(gl_VertexID); v_state = vec4(${expression}); }`;

const wgsl = (expression: string) => `@group(0) @binding(1) var<storage, read_write> particles: array<vec4f>;
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let s = particles[id.x]; let k = id.x; particles[id.x] = vec4f(${expression});
}`;

/** Runs a shader over `state` in WebAssembly. */
function runWasm(shader: Shader, state: Float32Array, uniforms: Invocation['uniforms'] = {}) {
  const capacity = state.length / 4;
  const instance = new WebAssembly.Instance(new WebAssembly.Module(generate(shader, capacity)), imports);
  const program = connect(shader, capacity, instance);
  program.state.set(state);
  for (const name in uniforms) program.set(name, uniforms[name]);
  program.run(0, capacity);
  return program.state.slice(0, state.length);
}

/** Bit for bit, except that one NaN is as good as another. */
const same = (a: number, b: number) => Object.is(a, b);

/** Evaluates an expression for one particle in both engines, checks that they agree, and returns it. */
function evaluate(shader: Shader, particle: number[], index = 0) {
  const state = new Float32Array((Math.ceil((index + 1) / 4) * 4) * 4);
  state.set(particle, index * 4);
  const slow = interpret(shader, { uniforms: {}, state, index }).state;
  const fast = runWasm(shader, state).subarray(index * 4, index * 4 + 4);
  slow.forEach((value, k) => assert.ok(same(value, fast[k]), `component ${k}: interpreter ${value}, WebAssembly ${fast[k]}`));
  return slow;
}

test('the lexer keeps every character accounted for', () => {
  const source = 'float a=1.5e-3;// x>>=2\n/* two\nlines */ b>>=0x1Fu;';
  const tokens = tokenize(source);
  assert.deepEqual(tokens.map((token) => token.text), ['float', 'a', '=', '1.5e-3', ';', '// x>>=2', '/* two\nlines */', 'b', '>>=', '0x1Fu', ';', 'end of file']);
  for (const { text, start, end, kind } of tokens) if (kind !== 'end') assert.equal(source.slice(start, end), text);
});

test('errors name the line and column of what is wrong', () => {
  const cases: Array<[() => Shader, RegExp]> = [
    [() => compileGlsl('void main() {\n  float a = b;\n}'), /^2:13 Nothing called b/],
    [() => compileGlsl('void main() {\n  float a = 1;\n}'), /^2:13 a is float, its value int/],
    [() => compileGlsl('void main() { vec2 a = vec2(1.0, 2.0, 3.0); }'), /^1:24 vec2 needs 2 components, not 3/],
    [() => compileGlsl('void main() { const float a = 1.0; a = 2.0; }'), /^1:36 a cannot be changed/],
    [() => compileGlsl('float f() { return; } void main() {}'), /^1:13 This function returns float/],
    [() => compileGlsl('void main() { for (;;) {} }'), /^1:15 Nothing called for/],
    [() => compileGlsl('void main() { float a = 1.0;'), /^1:29 Expected an expression, found end of file/],
    [() => compileWgsl('@compute fn main() { let a = 1u + 1.5; }'), /^1:30 u32 \+ f32 has no meaning/],
    [() => compileWgsl('@compute fn main() { let a = vec3f(1.0).w; }'), /^1:41 vec3<f32> has no component w/],
    [() => compileWgsl('fn main() {}'), /No @compute function/],
  ];
  for (const [compile, message] of cases) {
    assert.throws(compile, (error) => error instanceof ShaderError && (assert.match(error.message, message), true));
  }
});

test('precedence and swizzles read as they do on the GPU', () => {
  const particle = [0.5, 2, 3, 4];
  assert.deepEqual(evaluate(compileGlsl(glsl('s.x + s.y * s.z - s.w / s.y, -s.y * s.y, (s.x + s.y) * s.z, s.x - s.y - s.z')), particle), [4.5, -4, 7.5, -4.5]);
  assert.deepEqual(evaluate(compileGlsl(glsl('s.wzyx')), particle), [4, 3, 2, 0.5]);
  assert.deepEqual(evaluate(compileWgsl(wgsl('s.xy.yx, s.bg')), particle), [2, 0.5, 3, 2]);
  assert.deepEqual(evaluate(compileGlsl(glsl('float(6u ^ 3u & 1u | 8u), float(1u << 2u + 1u), 0.0, 0.0')), particle).slice(0, 2), [15, 8]);
});

test('built-in functions match their definitions', () => {
  const particle = [-1.25, 0.75, 2.5, 0.1].map(f32);
  const [x, y, z, w] = particle;
  const smooth = (() => { const t = f32(f32(y - 0) / f32(1 - 0)); return f32(f32(t * t) * f32(3 - f32(2 * t))); })();
  assert.deepEqual(evaluate(compileGlsl(glsl('floor(s.x), fract(s.x), abs(s.x), exp(s.w)')), particle), [-2, 0.75, 1.25, f32(Math.exp(w))]);
  assert.deepEqual(evaluate(compileGlsl(glsl('min(s.x, s.y), max(s.x, s.y), step(s.x, s.y), step(s.y, s.x)')), particle), [x, y, 1, 0]);
  assert.deepEqual(evaluate(compileGlsl(glsl('mix(s.x, s.z, 0.5), smoothstep(0.0, 1.0, s.y), smoothstep(0.0, 1.0, s.x), smoothstep(0.0, 1.0, s.z)')), particle), [0.625, smooth, 0, 1]);
  assert.deepEqual(evaluate(compileGlsl(glsl('dot(s.xy, s.zw), 0.0, 0.0, 0.0')), particle)[0], f32(f32(x * z) + f32(y * w)));
});

test('integers wrap at 32 bits and shift by the lane', () => {
  const shader = compileWgsl(wgsl('f32(k * 4294967295u), f32(2147483648u >> k), f32((k << 31u) >> 31u), f32(0u - k)'));
  for (let index = 0; index < 8; index++) {
    const expected = [Math.imul(index, -1) >>> 0, 0x80000000 >>> index, ((index << 31) >>> 0) >>> 31, -index >>> 0].map(f32);
    assert.deepEqual(evaluate(shader, [0, 0, 0, 0], index), expected);
  }
});

test('every operator binds as tightly as the language says', () => {
  const [a, b, c] = [6, 3, 5];
  const cases: Array<[string, number]> = [
    ['k | 6u ^ 3u', a ^ b], ['k | 6u & 3u ^ 5u', (a & b) ^ c], ['6u | 3u & 5u', a | (b & c)], ['6u ^ 3u | 5u', (a ^ b) | c],
    ['1u + 2u << 3u', 24], ['64u >> 1u + 2u', 8], ['6u - 3u - 2u', 1], ['2u + 3u * 5u', 17],
  ];
  for (const [text, expected] of cases) assert.equal(evaluate(compileGlsl(glsl(`float(${text}), 0.0, 0.0, 0.0`)), [0, 0, 0, 0])[0], expected, text);
  const truth: Array<[string, number]> = [
    ['s.y < 1.0 && s.y < 1.0 || s.z < 1.0', 1], ['s.z < 1.0 || s.x < 1.0 && s.y < 1.0', 1], ['!(s.x < 1.0) || s.y == 2.0', 1],
    ['s.x + 1.0 < s.y', 1], ['s.y < s.x + 1.0', 0], ['s.x != 0.0 && s.y >= 2.0 && s.y <= 2.0', 0],
  ];
  for (const [text, expected] of truth) {
    const shader = compileGlsl(`in vec4 a_state; out vec4 v_state; void main() { vec4 s = a_state; v_state = vec4(0.0); if (${text}) { v_state.x = 1.0; } }`);
    assert.equal(evaluate(shader, [0, 2, 0, 0])[0], expected, text);
  }
});

test('numbers change type as WGSL says: truncated, clamped, and NaN to zero', () => {
  const signed = compileWgsl(wgsl('f32(i32(s.x)), f32(i32(s.y)), f32(i32(s.z)), f32(i32(s.x) >> 1u)'));
  const unsigned = compileWgsl(wgsl('f32(u32(s.x)), f32(u32(s.y)), f32(u32(s.z)), f32(u32(i32(s.x)))'));
  const particle = [-7.9, 1e20, NaN, 0].map(f32);
  // Clamped to the last float that fits, not to the last integer.
  assert.deepEqual(evaluate(signed, particle), [-7, 2 ** 31 - 128, 0, -4]);
  assert.deepEqual(evaluate(unsigned, particle), [0, 2 ** 32 - 256, 0, 2 ** 32]);
  assert.deepEqual(evaluate(signed, [-1e20, 2.5, -2.5, 0]), [-(2 ** 31), 2, -2, -(2 ** 30)]);
});

test('WGSL literals fold in double precision and round once', () => {
  // 0.1 + 0.2 in doubles rounds to another float than the sum of the two floats does.
  const [folded] = evaluate(compileWgsl(wgsl('16777216.0 + 1.0 - 16777216.0, 0.0, 0.0, 0.0')), [0, 0, 0, 0]);
  const [rounded] = evaluate(compileGlsl(glsl('16777216.0 + 1.0 - 16777216.0, 0.0, 0.0, 0.0')), [0, 0, 0, 0]);
  assert.deepEqual([folded, rounded], [1, 0]);
});

test('lanes that disagree at a branch keep their own results', () => {
  const shader = compileGlsl(`in vec4 a_state; out vec4 v_state;
    float f(float x) { if (x < 1.0) { return 10.0; } else if (x < 2.0) { return 20.0; } float y = x * 2.0; if (x > 2.5) { return y; } return -y; }
    void main() { vec4 r = a_state; if (r.x > 0.5) { r.yz = r.zy; r.w = f(r.x); } else { r.w = -1.0; } v_state = r; }`);
  const state = Float32Array.from([0, 1, 2, 3, 1, 1, 2, 3, 2, 1, 2, 3, 3, 1, 2, 3]);
  const expected = [0, 1, 2, -1, 1, 2, 1, 20, 2, 2, 1, -4, 3, 2, 1, 6];
  assert.deepEqual([...runWasm(shader, state)], expected);
  assert.deepEqual([0, 1, 2, 3].flatMap((index) => interpret(shader, { uniforms: {}, state, index }).state), expected);
});

test('GLSL parameters are copies a function may change; running past the end is refused', () => {
  const shader = compileGlsl(`in vec4 a_state; out vec4 v_state;
    float twice(float x) { x *= 2.0; return x; }
    void main() { float a = a_state.x; float b = twice(a); v_state = vec4(a, b, 0.0, 0.0); }`);
  assert.deepEqual(evaluate(shader, [3, 0, 0, 0]), [3, 6, 0, 0]);
  const program = connect(shader, 8, new WebAssembly.Instance(new WebAssembly.Module(generate(shader, 8)), imports));
  assert.throws(() => program.run(0, 12), RangeError);
  assert.throws(() => program.run(-4, 4), RangeError);
});

test('a branch may change the variable it was chosen by', () => {
  const shader = compileGlsl(`in vec4 a_state; out vec4 v_state;
    void main() { bool b = a_state.x > 0.5; float r = 0.0; if (b) { b = a_state.x > 2.0; r += 1.0; } else { r += 2.0; } v_state = vec4(r); }`);
  assert.deepEqual([...runWasm(shader, Float32Array.from([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]))].filter((_, k) => k % 4 === 0), [2, 1, 2, 1]);
});

test('integer literals wrap when negated, and keep their own type in a shift', () => {
  assert.deepEqual(evaluate(compileGlsl(glsl('float(-1u), float(-1u >> 31u), 0.0, 0.0')), [0, 0, 0, 0]).slice(0, 2), [2 ** 32, 1]);
  assert.deepEqual(evaluate(compileWgsl(wgsl('f32(-8 >> k), f32(0x1Fi), f32(3u - 5u), 0.0')), [0, 0, 0, 0], 1), [-4, 31, f32(2 ** 32 - 2), 0]);
  assert.equal(evaluate(compileWgsl(`fn step(a: f32, b: f32) -> f32 { return a + b; }\n${wgsl('step(1.0, 2.0), 0.0, 0.0, 0.0')}`), [0, 0, 0, 0])[0], 3, 'a function of its own, not the built-in');
  const layout = compileWgsl(`struct A { a: vec3f, b: f32, c: vec2f } struct B { a: f32 }
    @group(0) @binding(0) var<uniform> sim: A;\n${wgsl('0.0, 0.0, 0.0, 0.0')}`);
  assert.deepEqual([layout.uniformSize, layout.uniforms.map((uniform) => uniform.offset)], [32, [0, 12, 16]], 'the size of the struct in use');
});

test('what would be guessed at is refused', () => {
  const main = (body: string) => `in vec4 a_state; out vec4 v_state; ${body}`;
  const store = (body: string, before = '') => `@group(0) @binding(1) var<storage, read_write> particles: array<vec4f>; ${before}
    @compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3u) { let k = id.x; ${body} }`;
  const refused: Array<[() => Shader, RegExp]> = [
    [() => compileGlsl('#if 0\nvoid main() {}\n#endif'), /only directive/],
    [() => compileGlsl('/* /* */ void main() {}'), /nested comment/],
    [() => compileGlsl('// one \\\nvoid main() {}'), /backslash/],
    [() => compileGlsl('layout(location = 0'), /Expected \)/],
    [() => compileGlsl('uniform bool u_on; void main() {}'), /uniform bool/],
    [() => compileGlsl(main('void main() { float r = 1.0; --r; v_state = vec4(r); }')), /found --/],
    [() => compileGlsl(main('void put() { v_state = vec4(1.0); } void main() { v_state = a_state; }')), /out of a helper/],
    [() => compileGlsl(glsl('float(08), 0.0, 0.0, 0.0')), /counts by eights/],
    [() => compileWgsl(wgsl('f32(010), 0.0, 0.0, 0.0')), /no whole number begins with 0/],
    [() => compileGlsl(glsl('1f, 0.0, 0.0, 0.0')), /not a number/],
    [() => compileGlsl(glsl('vec4(any(s.xy < s.zw))')), /with functions/],
    [() => compileWgsl(wgsl('f32(k + 1u << 3u), 0.0, 0.0, 0.0')), /parentheses where \+ meets <</],
    [() => compileWgsl(wgsl('f32(-1u), 0.0, 0.0, 0.0')), /no negative/],
    [() => compileWgsl(wgsl('1e40, 0.0, 0.0, 0.0')), /32 bits/],
    [() => compileWgsl(wgsl('max(3, 1), 0.0, 0.0, 0.0')), /whole numbers/],
    [() => compileWgsl(wgsl('min(s, 1.0)')), /min does not take/],
    [() => compileWgsl(store('let a: u32 = -1; particles[k] = vec4f(0.0);')), /does not fit u32/],
    [() => compileWgsl(store('particles[k] = vec4f(9.0); let t = particles[k];')), /read after it was written/],
    [() => compileWgsl(store('let q = particles[k - 1u]; particles[k] = q;')), /its own particle/],
    [() => compileWgsl(store('particles[k] = get(k);', 'fn get(i: u32) -> vec4f { return particles[i]; }')), /out of a helper/],
  ];
  for (const [compile, message] of refused) assert.throws(compile, (error) => error instanceof ShaderError && (assert.match(error.message, message), true));
});

test('random programs: two languages and two engines give the same bits', () => {
  forAll(
    (random) => Math.floor(random() * 2 ** 32),
    (seed) => {
      const random = mulberry32(seed);
      const text = randomShader(random);
      const [a, b] = [compileGlsl(text.glsl), compileWgsl(text.wgsl)];
      const state = Float32Array.from({ length: 32 }, () => (random() - 0.5) * 8);
      const values = { scale: [random() * 4 - 2], offset: [random(), -random(), random() * 9], seed: [Math.floor(random() * 2 ** 32)] };
      const forA = Object.fromEntries(Object.entries(values).map(([name, value]) => [`u_${name}`, value]));
      const forB = Object.fromEntries(Object.entries(values).map(([name, value]) => [`sim.${name}`, value]));
      const fast = [runWasm(a, state, forA), runWasm(b, state, forB)];
      for (let index = 0; index < 8; index++) {
        const slow = [interpret(a, { uniforms: forA, state, index }).state, interpret(b, { uniforms: forB, state, index }).state];
        for (let k = 0; k < 4; k++) {
          const results = [slow[0][k], slow[1][k], fast[0][index * 4 + k], fast[1][index * 4 + k]];
          assert.ok(results.every((value) => same(value, results[0])), `particle ${index}, component ${k}: ${results.join(' ')}\n${text.glsl}\n${text.wgsl}`);
        }
      }
    },
  );
});
