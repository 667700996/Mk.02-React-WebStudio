import assert from 'node:assert/strict';
import test from 'node:test';
import { gen, mulberry32 } from './support/property.ts';
import { bitsOf, cos, exp, sin } from '../src/lib/shader/elementary.ts';
import { exactly } from '../src/lib/shader/exact.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { interpret } from '../src/lib/shader/interpret.ts';
import { load } from '../src/lib/shader/wasm.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { writeShader } from '../src/lib/shader/write.ts';
import { checksum, CROWD, differing, firstState, onProcessor, onWebGL, onWebGPU, RECORDED, sideBySide, spell, STEPS, visitor, type Engine, type Standing } from '../src/lib/trace/accord.ts';
import { TooSlow } from '../src/lib/trace/screen.ts';
import { anyCase } from '../src/lib/trace/faults.ts';
import { compileField, uniformsFor, type Language } from '../src/lib/trace/twin.ts';
import { fakeWebGL, fakeWebGPU, within } from './support/gpus.ts';
import { randomShader } from './support/shaders.ts';

const read = (text: string, language: Language) => (language === 'glsl' ? compileGlsl(text) : compileWgsl(text));
/** A NaN may be written in many ways, and nobody can say which will come. */
const settled = (word: number) => ((word & 0x7fffffff) >>> 0 > 0x7f800000 ? 0x7fc00000 : word >>> 0);
const wordsOf = (values: ArrayLike<number>) => Array.from(values, (value) => settled(bitsOf(value)));

/** The numbers that arithmetic goes wrong on: zeros, the ends of the subnormal and normal ranges, infinities, NaN, whole numbers' limits. */
const HARD = [0, 0x80000000, 1, 0x80000001, 0x7fffff, 0x807fffff, 0x800000, 0x80800000, 0x7f7fffff, 0xff7fffff, 0x7f800000, 0xff800000, 0x7fc00000, 0x3f800000, 0xbf800000, 0x3f000000, 0x3effffff, 0x4b000000, 0x4b800000, 0x4f000000, 0x4f800000, 0xcf000000];

function anyWords(random: () => number, count: number): Uint32Array {
  const words = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const kind = random();
    words[i] = kind < 0.1 ? HARD[Math.floor(random() * HARD.length)]
      : kind < 0.35 ? random() * 2 ** 32
      : kind < 0.5 && i ? (words[i - 1] ^ (random() < 0.5 ? 2 ** 31 : 0)) + Math.floor(random() * 5 - 2) // Almost the last one, or its opposite: sums that cancel.
      : bitsOf((random() - 0.5) * 2 ** (random() * 40 - 20));
  }
  return words;
}

const OPERATIONS: Record<string, string> = {
  'sums and products': 'b = vec4(a.x + a.y, a.x * a.y, a.x - a.y, -a.z);',
  'quotients and roots': 'b = vec4(a.x / a.y, a.z / a.w, sqrt(a.x), length(a.xy));',
  'order': 'b = vec4(min(a.x, a.y), max(a.x, a.y), step(a.x, a.y), abs(a.x));',
  'comparisons': 'b = vec4(0.0); if (a.x < a.y) { b.x = 1.0; } if (a.x <= a.y) { b.y = 1.0; } if (a.x == a.y) { b.z = 1.0; } if (a.x != a.y) { b.w = 1.0; } if (a.x > a.y) { b.x = 2.0; } if (a.x >= a.y) { b.y = b.y + 2.0; }',
  'whole numbers': 'b = vec4(floor(a.x), fract(a.y), float(uint(a.z)), float(int(a.w)));',
  'whole numbers of all sizes': 'uint n = uint(gl_VertexID) * 2654435761u; b = vec4(float(n), float(int(n)), float(n >> 7u), float(n >> 20u));',
  'functions made of others': 'b = vec4(mix(a.x, a.y, a.z), smoothstep(a.x, a.y, a.z), dot(a.xy, a.zw), 0.0);',
  'what changes nothing, and what does': 'b = vec4(a.x + 0.0, a.y + (-0.0), a.z * 1.0 - 0.0, 0.0 + a.w / 1.0);',
  'powers and turns': 'b = vec4(exp(a.x), sin(a.y), cos(a.z), exp(a.w));',
};

test('floating point made of whole numbers is the processor’s own, to the last bit', async () => {
  const particles = 25_000;
  const words = anyWords(mulberry32(8), particles * 4);
  for (const [what, body] of Object.entries(OPERATIONS)) {
    const shader = compileGlsl(`#version 300 es\nin vec4 a;\nout vec4 b;\nvoid main() { ${body} }`);
    const [mine, theirs] = await Promise.all([exactly(shader), shader].map(async (each) => {
      const { state, run } = await load(each, particles);
      const memory = new Uint32Array(state.buffer, state.byteOffset, state.length);
      memory.set(words);
      run(0, particles);
      return memory;
    }));
    const wrong = mine.findIndex((word, i) => settled(word) !== settled(theirs[i]));
    const from = wrong - (wrong % 4);
    assert.equal(wrong, -1, `${what}, component ${wrong % 4} of ${Array.from(words.slice(from, from + 4), (word) => word.toString(16))}: ${mine[wrong]?.toString(16)}, not ${theirs[wrong]?.toString(16)}`);
  }
});

test('no float is left in an exact shader, in either language', () => {
  for (const language of ['glsl', 'wgsl'] as const) {
    const exact = exactly(compileField(language));
    for (const to of ['glsl', 'wgsl'] as const) {
      if (to === 'glsl') assert.match(writeShader(exact, to), /^flat out uvec4 v_state;$/m);
      const text = writeShader(exact, to).replace(/precision highp float;/, '');
      assert.doesNotMatch(text, /\bfloat\b|\bb?vec[234]\b|\bvec[234]f\b|\bf32\b|\d\.\d|\b(?:exp|floor|sqrt|min|max|dot|mix|step)\(/, `${language} → ${to}`);
    }
  }
});

test('the field in whole numbers, written in either language and read again, moves every particle alike', async () => {
  const random = mulberry32(21);
  const cases = Array.from({ length: 60 }, () => anyCase(random));
  for (const language of ['glsl', 'wgsl'] as const) {
    const shader = compileField(language);
    const exact = exactly(shader);
    const made = [{ to: 'as made', engine: exact }, ...(['glsl', 'wgsl'] as const).map((to) => ({ to, engine: read(writeShader(exact, to), to) }))];
    const engines = await Promise.all(made.map(async ({ to, engine }) => ({ to, engine: await load(engine, 1024) })));
    for (const { particle, input, index } of cases) {
      const uniforms = uniformsFor(language, input);
      const state = [...Array<number>(index * 4).fill(0), ...particle];
      const expected = wordsOf(interpret(shader, { uniforms, state, index }).state);
      for (const { to, engine } of engines) {
        const words = new Uint32Array(engine.state.buffer, engine.state.byteOffset + index * 16, 4);
        for (const { name, type } of shader.uniforms) {
          engine.set(to === 'as made' ? name : `${to === 'wgsl' ? 'given.' : ''}${name.replaceAll('.', '_')}`, type.scalar === 'f32' ? uniforms[name].map(bitsOf) : uniforms[name]);
        }
        words.set(particle.map(bitsOf));
        engine.run(index, index + 1);
        assert.deepEqual(Array.from(words, settled), expected, `${language} → ${to}`);
      }
    }
  }
});

test('so does a shader of any other kind', () => {
  for (let seed = 0; seed < 40; seed++) {
    const random = mulberry32(seed);
    const { glsl } = randomShader(random);
    const f = () => Math.fround(gen.float(-4, 4)(random));
    const [scale, offset, state, seeds] = [[f()], [f(), f(), f()], [f(), f(), f(), f()], [gen.int(0, 2 ** 32 - 1)(random)]];
    const shader = compileGlsl(glsl);
    const floats = interpret(shader, { uniforms: { u_scale: scale, u_offset: offset, u_seed: seeds }, state }).state;
    const words = interpret(exactly(shader), { uniforms: { u_scale: scale.map(bitsOf), u_offset: offset.map(bitsOf), u_seed: seeds }, state: state.map(bitsOf) }).state;
    assert.deepEqual(words.map(settled), wordsOf(floats), glsl);
  }
});

test('a parameter that is changed on one way only keeps its value on the other', () => {
  const shader = compileGlsl(`#version 300 es
in vec4 a;
out vec4 b;
float capped(float x) { if (x > 1.0) { x = 1.0; } return x; }
void main() { b = vec4(capped(a.x), capped(a.y), 0.0, 0.0); }`);
  assert.deepEqual(interpret(exactly(shader), { uniforms: {}, state: [0.25, 7, 0, 0].map(bitsOf) }).state, [0.25, 1, 0, 0].map(bitsOf));
});

test('no shift goes further than a word is long, which GLSL would leave undefined', () => {
  const words = anyWords(mulberry32(12), 1200 * 4);
  let shifts = 0;
  for (const [what, body] of Object.entries(OPERATIONS)) {
    const exact = exactly(compileGlsl(`#version 300 es\nin vec4 a;\nout vec4 b;\nvoid main() { ${body} }`));
    for (let i = 0; i < 1200; i++) {
      const { trace } = interpret(exact, { uniforms: {}, state: [0, 0, 0, 0, ...words.slice(i * 4, i * 4 + 4)], index: 1 });
      trace.nodes.forEach((node, event) => {
        if (node.op !== 'binary' || (node.operator !== '<<' && node.operator !== '>>')) return;
        shifts += 1;
        const [by] = trace.values[trace.inputs[event][1]];
        assert.ok(by < 32, `${what}: ${node.operator} ${by}`);
      });
    }
  }
  assert.ok(shifts > 100_000);
});

test('a power is within two units in the last place, a sine and a cosine within 1.2e-7', () => {
  const random = mulberry32(4);
  for (let i = 0; i < 60_000; i++) {
    const x = Math.fround((random() * 2 - 1) * 87);
    const power = Math.exp(x);
    assert.ok(Math.abs(exp(x) - power) <= 2 * 2 ** (Math.floor(Math.log2(power)) - 23), `exp(${x}) = ${exp(x)}, not ${power}`);
    const angle = Math.fround((random() * 2 - 1) * (i % 2 ? 3000 : 7));
    assert.ok(Math.abs(sin(angle) - Math.sin(angle)) < 1.2e-7 && Math.abs(cos(angle) - Math.cos(angle)) < 1.2e-7, String(angle));
  }
  assert.deepEqual([exp(0), exp(-Infinity), exp(Infinity), exp(NaN), cos(0), sin(Infinity)], [1, 0, Infinity, NaN, 1, NaN]);
  assert.ok(Math.abs(sin(1e12)) <= 1); // Wrong, but a sine.
});

test('the run that visitors repeat ends at the number that is printed', async () => {
  const [written, exact] = await Promise.all([onProcessor(), onProcessor(exactly(compileField('wgsl')))]);
  const inputs = Array.from({ length: STEPS }, (_, i) => visitor(i + 1));
  const first = [...inputs.slice(0, 2), ...inputs.slice(STEPS / 2, STEPS / 2 + 2)]; // With the pointer away, and with it there.
  [written, exact].forEach((engine) => engine.advance(first));
  assert.deepEqual(await exact.read(), await written.read());

  const again = await onProcessor(compileField('wgsl'));
  again.advance(inputs);
  assert.equal(spell(checksum(await again.read())), spell(RECORDED));
});

test('the checksum and the count see a single bit', () => {
  const state = firstState();
  const changed = state.slice();
  changed[4 * 77 + 2] ^= 1;
  assert.notEqual(checksum(changed), checksum(state));
  assert.deepEqual(Array.from(differing(changed, state)).flatMap((off, i) => (off ? [i] : [])), [77]);
  assert.equal(differing(state, state).length, CROWD);
});

const inputs = Array.from({ length: STEPS }, (_, i) => visitor(i + 1));

test('each API is given the right shader, uniforms and buffers, and gives the particles back', async () => {
  const [gl, gpu] = [fakeWebGL(CROWD), fakeWebGPU(CROWD)];
  await within({ document: gl.document, gpu: gpu.gpu }, async () => {
    const steps = [inputs[0], inputs[STEPS - 1], inputs[1]]; // An odd number, so that a buffer left out would show.
    const processor = await onProcessor();
    processor.advance(steps);
    for (const [start, exact] of [[onWebGL, false], [onWebGL, true], [onWebGPU, false], [onWebGPU, true]] as const) {
      const engine = await start(exact);
      engine!.advance(steps.slice(0, 2));
      await engine!.read();
      engine!.advance(steps.slice(2));
      // These two round floats in a way of their own, and only that is not asked of them in whole numbers.
      const off = differing(await engine!.read(), await processor.read());
      assert.deepEqual([off[0], off.lastIndexOf(1) > 0], [exact ? 0 : 1, false], `${start.name}, ${exact ? 'exact' : 'as written'}`);
      engine!.dispose();
    }
  });
  assert.deepEqual([gl.seen, gpu.seen], [{ made: 2, lost: 2 }, { made: 2, destroyed: 2 }]);
});

test('a processor that plays the GPU is asked for the shader as written only', async () => {
  const gl = fakeWebGL(CROWD, 'ANGLE (Google, Vulkan 1.3 (SwiftShader Device (LLVM 10.0.0)), SwiftShader driver)');
  await within({ document: gl.document, gpu: fakeWebGPU(CROWD, { architecture: 'swiftshader', description: '' }).gpu }, async () => {
    await assert.rejects(onWebGL(true), TooSlow);
    assert.equal(gl.seen.lost, 1);
    await assert.rejects(onWebGPU(true), TooSlow);
    assert.ok(await onWebGL(false) && await onWebGPU(false));
  });
  await within({ gpu: fakeWebGPU(CROWD, { isFallbackAdapter: true }).gpu }, () => assert.rejects(onWebGPU(true), TooSlow));
});

/** The processor again, with something done to it. */
async function altered({ off = false, dies = false, gone = [] as number[] }): Promise<Engine> {
  const engine = await onProcessor();
  let step = 0;
  return {
    advance(steps) {
      step += steps.length;
      engine.advance(steps);
    },
    async read() {
      if (dies && step > 100) throw new Error('The GPU was lost');
      const words = (await engine.read()).slice();
      if (off) words[4 * 1234 + 1] ^= 1;
      return words;
    },
    dispose: () => void gone.push(step),
  };
}

test('side by side, one bit counts, one failure stops nothing, and everything is given back', async () => {
  const gone: number[] = [];
  let last: Standing | null = null;
  const start = { WebGL2: (exact: boolean) => altered({ off: !exact, gone }), WebGPU: (exact: boolean) => altered({ dies: exact, gone }) };
  for await (const next of sideBySide(() => false, start)) last = next;
  const { runs, step, processor } = last!;
  assert.deepEqual([step, processor], [STEPS, RECORDED]);
  const said = runs.map(({ api, exact, state, sum, differing }) => [api, exact, state, state === 'done' && sum === RECORDED, state === 'done' && differing!.indexOf(1)]);
  assert.deepEqual(said, [['WebGL2', false, 'done', false, 1234], ['WebGPU', false, 'done', true, -1], ['WebGL2', true, 'done', true, -1], ['WebGPU', true, 'failed', false, false]]);
  assert.equal(gone.length, 4);
  assert.ok(Math.min(...gone) < STEPS && gone.filter((at) => at === STEPS).length === 3);
});

test('without any GPU the processor still comes to the end, and a run can be stopped', async () => {
  const none = { WebGL2: async () => null, WebGPU: async () => null };
  let last: Standing | null = null;
  for await (const next of sideBySide(() => false, none)) last = next;
  assert.deepEqual([last!.step, last!.processor, ...last!.runs.map(({ state }) => state)], [STEPS, RECORDED, 'absent', 'absent', 'absent', 'absent']);
  let told = 0;
  for await (const next of sideBySide(() => told > 5, none)) told += next ? 1 : 0;
  assert.equal(told, 6);
});
