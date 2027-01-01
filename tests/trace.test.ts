import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { easePointer, movePointer, restingPointer } from '../src/lib/field/pointer.ts';
import { createWebGPURenderer } from '../src/lib/field/webgpu.ts';
import { SIMULATION_UNIFORM_SIZE } from '../src/lib/field/wgsl.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { interpret, type Trace } from '../src/lib/shader/interpret.ts';
import type { Shader } from '../src/lib/shader/ir.ts';
import { slice } from '../src/lib/shader/slice.ts';
import { annotate, describeEvent, inputsReached, lineAt, lineStarts } from '../src/lib/trace/annotate.ts';
import { enact, EXAMPLES, shippedLaw } from '../src/lib/trace/law.ts';
import { typeset } from '../src/lib/trace/listing.ts';
import { MEMORY } from '../src/lib/trace/picture.ts';
import { createSession, PARTICLES, type SessionStatus } from '../src/lib/trace/session.ts';
import { compareStates, compileField, createTwin, uniformsFor, type Agreement, type StepInput } from '../src/lib/trace/twin.ts';
import { forAll, mulberry32, type Random } from './support/property.ts';
import { browser, canvas, fakeGpu, randomStates, turns } from './support/session.ts';
import { randomShader } from './support/shaders.ts';

const shaders = { glsl: compileField('glsl'), wgsl: compileField('wgsl') };

/** Any input the loop could send, and a few it could not. */
const randomInput = (random: Random, count: number): StepInput => ({
  time: random() * 2000,
  dt: random() * 0.05,
  aspect: 0.3 + random() * 3,
  frame: Math.floor(random() * 2 ** 32),
  count,
  pointer: { x: random(), y: random(), strength: random() < 0.3 ? 0 : random(), vx: random() * 12 - 6, vy: random() * 12 - 6 },
});

test('the GLSL and the WGSL are one simulation, bit for bit, in both engines', async () => {
  const [a, b] = await Promise.all([createTwin('glsl', 512), createTwin('wgsl', 512)]);
  const random = mulberry32(1);
  // 200 dispatches of 512 particles: 102,400 invocations from unrelated states.
  for (let run = 0; run < 200; run++) {
    const start = randomStates(random, 512);
    const input = randomInput(random, 512);
    for (const twin of [a, b]) {
      twin.state.set(start);
      twin.advance(input, 0, 512);
    }
    assert.deepEqual(a.state, b.state);
    const index = Math.floor(random() * 512);
    for (const language of ['glsl', 'wgsl'] as const) {
      const { state } = interpret(shaders[language], { uniforms: uniformsFor(language, input), state: start, index });
      assert.deepEqual(state, [...a.state.subarray(index * 4, index * 4 + 4)]);
    }
  }
});

test('the twin lands where real GPUs did, a step, a second and ten seconds on', async () => {
  const recorded = JSON.parse(readFileSync(new URL('./fixtures/gpu.json', import.meta.url), 'utf8')) as {
    steps: number[];
    devices: Array<{ name: string; states: string[] }>;
  };
  const twin = await createTwin('wgsl', 256);
  // The recording ran 4,096 particles from this seed; no particle knows of any other.
  twin.state.set(randomStates(mulberry32(2026), 256));
  for (let frame = 1; frame <= 600; frame++) {
    // The pointer rests for 300 steps, then circles the middle at half strength.
    const stirred = frame > 300 ? 1 : 0;
    const angle = frame / 40;
    const pointer = {
      x: 0.5 + stirred * 0.2 * Math.cos(angle),
      y: 0.5 + stirred * 0.2 * Math.sin(angle),
      strength: stirred * 0.5,
      vx: -stirred * 0.3 * Math.sin(angle),
      vy: stirred * 0.3 * Math.cos(angle),
    };
    twin.advance({ time: 123.4 + frame / 60, dt: 1 / 60, aspect: 1.6, frame, count: 4096, pointer }, 0, 256);
    const at = recorded.steps.indexOf(frame);
    if (at < 0) continue;
    for (const { name, states } of recorded.devices) {
      const gpu = new Float32Array(Uint8Array.from(Buffer.from(states[at], 'base64')).buffer);
      const { median, p99, strays } = compareStates(gpu, twin.state, 256, 1440, 900);
      assert.ok(median <= 0.01 && p99 <= 0.1 && strays <= 1, `${name}, step ${frame}: median ${median} px, p99 ${p99} px, ${strays} strays`);
    }
  }
});

test('the flow has no divergence: what the curl promises, the shader keeps', async () => {
  const twin = await createTwin('glsl', 4);
  const input: StepInput = { time: 0, dt: 1 / 60, aspect: 1, frame: 1, count: 4, pointer: restingPointer() };
  const random = mulberry32(9);
  const h = 0.02;
  let divergence = 0;
  let gradient = 0;
  for (let i = 0; i < 400; i++) {
    const [x, y, time] = [0.1 + random() * 0.8, 0.1 + random() * 0.8, random() * 1000];
    const start = [x + h, y, 0, 0.5, x - h, y, 0, 0.5, x, y + h, 0, 0.5, x, y - h, 0, 0.5].map(Math.fround);
    twin.state.set(start);
    twin.advance({ ...input, time }, 0, 4);
    const velocity = twin.state.map((value, k) => (value - start[k]) * 60);
    const [dux, dvy, dvx, duy] = [velocity[0] - velocity[4], velocity[9] - velocity[13], velocity[1] - velocity[5], velocity[8] - velocity[12]];
    divergence += Math.abs(dux + dvy);
    gradient += Math.abs(dux) + Math.abs(dvy) + Math.abs(dvx) + Math.abs(duy);
  }
  assert.ok(divergence < gradient * 0.02, `divergence is ${((divergence / gradient) * 100).toFixed(2)}% of the velocity gradient`);
});

test('a foreseen path is the path taken, exactly, while the pointer behaves as assumed', async () => {
  const twin = await createTwin('wgsl', 16);
  twin.state.set(randomStates(mulberry32(3), 16));
  const pointer = { ...restingPointer(), strength: 0.7, vx: 1 };
  let input: StepInput = { time: 5, dt: 1 / 60, aspect: 1.5, frame: 10, count: 16, pointer };
  const before = twin.state.slice();
  const paths = twin.foresee(input, false, 6, 660);
  assert.deepEqual(twin.state, before, 'looking ahead leaves the present alone');
  assert.deepEqual(paths.map((path) => path.index), [4, 5, 6, 7]);
  for (const { index, points } of paths) assert.deepEqual([...points.subarray(0, 2)], [...before.subarray(index * 4, index * 4 + 2)]);

  const longest = Math.max(...paths.map((path) => path.length));
  assert.ok(longest > 60 && longest <= 661);
  for (let step = 1; step < longest; step++) {
    input = { ...input, time: input.time + input.dt, frame: input.frame + 1, pointer: { ...input.pointer } };
    easePointer(input.pointer, false, input.dt);
    twin.advance(input, 0, 16);
    for (const { index, points, length } of paths) {
      if (step < length) assert.deepEqual([...points.subarray(step * 2, step * 2 + 2)], [...twin.state.subarray(index * 4, index * 4 + 2)]);
    }
  }
});

/** The event of a statement of `main`, which runs at most once, or undefined. */
const eventOf = (trace: Trace, start: number) => trace.steps.find((step) => trace.nodes[step].start === start && trace.call[step] === 0);

function assertSliceSound(shader: Shader, uniforms: Record<string, readonly number[]>, state: Float32Array, index: number, random: Random) {
  const { trace } = interpret(shader, { uniforms, state, index });
  const own = trace.steps.filter((step) => trace.call[step] === 0 && trace.values[step].length);
  const target = own[Math.floor(random() * own.length)];
  const component = Math.floor(random() * trace.values[target].length);
  const reached = inputsReached(trace, slice(trace, target, 1 << component));

  // Change every input component the slice does not mention, all at once.
  const outside = (name: string, k: number) => !((reached.get(name) ?? 0) & (1 << k));
  const wild = (name: string, value: readonly number[]) => value.map((v, k) => (outside(name, k) ? (name.endsWith('eed') || name.endsWith('rame') ? 12345 : v + 1 + random()) : v));
  const changed = Object.fromEntries(Object.entries(uniforms).map(([name, value]) => [name, wild(name, value)]));
  const particle = shader.language === 'glsl' ? 'a_state' : 'particles';
  const other = state.slice();
  other.set(wild(particle, [...state.subarray(index * 4, index * 4 + 4)]), index * 4);

  const again = interpret(shader, { uniforms: changed, state: other, index }).trace;
  const event = eventOf(again, trace.nodes[target].start);
  assert.ok(event !== undefined, 'the statement still runs');
  assert.ok(Object.is(again.values[event][component], trace.values[target][component]), `${describeEvent(trace, target)} became ${describeEvent(again, event)}`);
  return reached;
}

test('nothing outside a slice can change its value: the field and random programs', () => {
  let narrow = 0;
  forAll(
    (random) => Math.floor(random() * 2 ** 32),
    (seed) => {
      const random = mulberry32(seed);
      const input = randomInput(random, 4);
      for (const language of ['glsl', 'wgsl'] as const) {
        const reached = assertSliceSound(shaders[language], uniformsFor(language, input), randomStates(random, 4), 1, random);
        if (reached.size < shaders[language].uniforms.length) narrow += 1;
      }
      const program = compileGlsl(randomShader(random).glsl);
      const uniforms = { u_scale: [random()], u_offset: [random(), random(), random()], u_seed: [Math.floor(random() * 2 ** 32)] };
      assertSliceSound(program, uniforms, randomStates(random, 4), 2, random);
    },
  );
  assert.ok(narrow > 0, 'a slice that always holds everything would pass, and be worthless');
});

test('a slice goes by component and remembers the branch not taken', () => {
  const shader = compileGlsl(`in vec4 a_state; uniform float u_a; uniform vec2 u_b; out vec4 v_state;
void main() {
  vec4 r = vec4(u_a, u_b, 1.0);
  if (a_state.x > 0.5) { r.w = 2.0; }
  v_state = r;
}`);
  const { trace } = interpret(shader, { uniforms: { u_a: [3], u_b: [4, 5] }, state: [0.1, 0, 0, 0], index: 0 });
  const last = trace.steps[trace.steps.length - 1];
  const reached = (component: number) => Object.fromEntries(inputsReached(trace, slice(trace, last, 1 << component)));
  assert.deepEqual(trace.values[last], [3, 4, 5, 1]);
  assert.deepEqual([reached(0), reached(2), reached(3)], [{ u_a: 1, a_state: 1 }, { u_b: 2, a_state: 1 }, { a_state: 1 }]);
});

test('a slice holds no more than it must', () => {
  const shader = compileGlsl(`in vec4 a_state; uniform vec4 u_a; uniform vec4 u_b; uniform float u_c; out vec4 v_state;
float pick(vec2 p, float unused) { return p.y; }
void main() {
  vec4 r = u_a.wzyx;
  r.yz = u_b.xw;
  vec4 made = vec4(r.xy, pick(u_b.yz, u_c), dot(u_a.xy, u_b.xy));
  bool early = u_a.x < 100.0 || u_c < 1.0;
  if (early) { made.x += 1.0; }
  v_state = made;
}`);
  const uniforms = { u_a: [1, 2, 3, 4], u_b: [5, 6, 7, 8], u_c: [9] };
  const { trace } = interpret(shader, { uniforms, state: [0, 0, 0, 0], index: 0 });
  const last = trace.steps[trace.steps.length - 1];
  const reached = [0, 1, 2, 3].map((component) => Object.fromEntries(inputsReached(trace, slice(trace, last, 1 << component))));
  // Every component is behind the `if`, which looked at u_a.x and, that being enough, not at u_c.
  assert.deepEqual(reached, [{ u_a: 0b1001 }, { u_a: 0b0001, u_b: 0b0001 }, { u_a: 0b0001, u_b: 0b0100 }, { u_a: 0b0011, u_b: 0b0011 }]);
  const made = trace.steps.find((step) => source(shader, trace, step).startsWith('vec4 made'))!;
  assert.deepEqual(Object.fromEntries(inputsReached(trace, slice(trace, made, 0b0001))), { u_a: 0b1000 }, 'and before the `if`, none is');
});

const source = (shader: Shader, trace: Trace, event: number) => shader.source.slice(trace.nodes[event].start, trace.nodes[event].end);

test('the score counts pixels, identical particles and other lives', () => {
  const a = Float32Array.from([0.5, 0.5, 0.2, 0.9, 0.1, 0.1, 0.2, 0.9, 0.3, 0.3, 0.999, 0.9]);
  const b = Float32Array.from([0.5, 0.5, 0.2, 0.9, 0.13, 0.14, 0.2, 0.9, 0.8, 0.3, 0, 0.9]);
  const { median, max, exact, strays } = compareStates(a, b, 3, 100, 200);
  assert.ok(Math.abs(median - Math.hypot(3, 8)) < 1e-4 && Math.abs(max - 50) < 1e-4);
  assert.deepEqual([exact, strays], [1 / 3, 1]);
});

test('a particle that both sides have nowhere is not measured, and one that only one side has nowhere is', () => {
  const nowhere = [NaN, 0.5, 0, 0];
  assert.equal(compareStates([...nowhere, 0, 0, 0, 0], [...nowhere, 0, 0, 0, 0], 2, 10, 10).max, 0);
  assert.equal(compareStates([...nowhere, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0], 2, 10, 10).max, Infinity);
  assert.ok(Number.isNaN(compareStates(nowhere, nowhere, 1, 10, 10).median));
});

test('the pointer drags a wake that is bounded and dies away', () => {
  const pointer = restingPointer();
  movePointer(pointer, 0.5, 0.5, null, 0, 2);
  assert.deepEqual([pointer.vx, pointer.vy], [0, 0]);
  // A tenth of the width and a twentieth of the height in 100 ms: 4 and −1 field units a second, half of it felt at once.
  movePointer(pointer, 0.6, 0.45, { x: 0.5, y: 0.5 }, 100, 2);
  assert.ok(Math.abs(pointer.vx - 2) < 1e-9 && Math.abs(pointer.vy + 0.5) < 1e-9);
  for (let i = 0; i < 20; i++) movePointer(pointer, i % 2, 0, { x: 0, y: 0 }, 1, 2);
  assert.ok(Math.abs(pointer.vx) <= 6);
  for (let i = 0; i < 300; i++) easePointer(pointer, false, 1 / 60);
  assert.ok(Math.abs(pointer.vx) < 1e-5);
  for (let i = 0; i < 300; i++) easePointer(pointer, true, 1 / 60);
  assert.ok(pointer.strength > 0.29 && pointer.strength < 0.31, 'at rest it only turns gently');
  for (let i = 0; i < 300; i++) {
    movePointer(pointer, 0.5 + 0.01 * (i % 2), 0.5, { x: 0.51 - 0.01 * (i % 2), y: 0.5 }, 16, 2);
    easePointer(pointer, true, 1 / 60);
  }
  assert.ok(pointer.strength > 0.99 && pointer.strength <= 1, 'and with all its strength as long as it moves');
});

test('typesetting loses nothing, and notes land on the line that computed them', () => {
  for (const { source } of Object.values(shaders)) {
    assert.equal(typeset(source).map((line) => line.map((piece) => piece.text).join('')).join('\n'), source);
  }
  assert.deepEqual(typeset('float a = f(1.0); // x')[0].filter((piece) => piece.kind !== 'space').map((piece) => piece.kind),
    ['keyword', 'name', 'symbol', 'call', 'symbol', 'number', 'symbol', 'symbol', 'comment']);
  const text = shaders.wgsl.source;
  const starts = lineStarts(text);
  const lines = text.split('\n');
  lines.forEach((content, line) => assert.equal(lineAt(starts, starts[line] + content.length), line));

  const input = randomInput(mulberry32(4), 4);
  const { trace } = interpret(shaders.wgsl, { uniforms: uniformsFor('wgsl', input), state: randomStates(mulberry32(5), 4), index: 3 });
  const notes = annotate(trace, starts);
  assert.equal(notes.get(lines.findIndex((line) => line.includes('let index = id.x')))?.[0].text, '3');
  assert.equal(notes.get(lines.findIndex((line) => line.includes('p0 *= norm.x')))?.length, 1);
  assert.equal(annotate(trace, starts, 1).size, 1);
});

test('the renderer writes its uniforms at the bytes where the shader reads them', async (t) => {
  // A GPU that accepts anything and remembers what is written to its uniform buffers.
  const written: ArrayBuffer[] = [];
  const anything: unknown = new Proxy(() => {}, {
    get: (_, key) => (key === 'then' ? undefined : key === Symbol.toPrimitive ? () => 8192 : anything),
    apply: () => anything,
  });
  const device = new Proxy({}, {
    get: (_, key) => {
      if (key === 'then') return undefined;
      if (key === 'lost') return new Promise(() => {});
      if (key === 'limits') return { maxTextureDimension2D: 8192 };
      if (key === 'queue') return { writeBuffer: (_b: unknown, _o: number, data: ArrayBuffer | ArrayBufferView) => written.push(ArrayBuffer.isView(data) ? data.buffer.slice(0) as ArrayBuffer : data.slice(0)), submit: () => {} };
      if (key === 'createBuffer') return ({ size }: { size: number }) => ({ getMappedRange: () => new ArrayBuffer(size), unmap: () => {} });
      return anything;
    },
  });
  const usage = { STORAGE: 1, COPY_SRC: 2, COPY_DST: 4, UNIFORM: 8, MAP_READ: 16, RENDER_ATTACHMENT: 32, TEXTURE_BINDING: 64, QUERY_RESOLVE: 128 };
  const gpu = { getPreferredCanvasFormat: () => 'bgra8unorm', requestAdapter: async () => ({ features: new Set(), requestDevice: async () => device }) };
  const globals = { navigator: { gpu }, GPUBufferUsage: usage, GPUTextureUsage: usage, GPUMapMode: { READ: 1 } };
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => (previous ? Object.defineProperty(globalThis, name, previous) : Reflect.deleteProperty(globalThis, name)));
  }

  const canvas = { width: 1, height: 1, getContext: () => anything } as unknown as OffscreenCanvas;
  const renderer = await createWebGPURenderer(canvas, 1024);
  assert.ok(renderer);
  renderer.setCount(777);
  renderer.resize(300, 200);
  const input = { time: 12.5, dt: 0.25, pointer: { x: 0.125, y: 0.375, strength: 0.5, vx: -2, vy: 3 } };
  renderer.frame(input);

  const block = new DataView(written.find((data) => data.byteLength === SIMULATION_UNIFORM_SIZE)!);
  const expected = uniformsFor('wgsl', { ...input, aspect: 1.5, frame: 1, count: 777 });
  assert.equal(shaders.wgsl.uniformSize, SIMULATION_UNIFORM_SIZE);
  for (const { name, type, offset } of shaders.wgsl.uniforms) {
    const found = Array.from({ length: type.size }, (_, k) => (type.scalar === 'f32' ? block.getFloat32(offset + k * 4, true) : block.getUint32(offset + k * 4, true)));
    assert.deepEqual(found, expected[name], name);
  }
});

test('a session keeps score against the GPU, through a lost context and a lost cause', async (t) => {
  browser();
  t.mock.method(Math, 'random', mulberry32(12));
  // The session follows fewer particles when the twin is slow, so its clock stands still until the end.
  let clock = 0;
  let tick = 0;
  t.mock.method(performance, 'now', () => (clock += tick));

  const gpu = await fakeGpu(mulberry32(11));
  let scores: Array<Agreement & { steps: number }> = [];
  const landings: number[] = [];
  let withdrawn = 0;
  let withdrawnScores = 0;
  let status: SessionStatus | null = null;
  let traces = 0;
  const session = await createSession(gpu.renderer, canvas, canvas(), 'wgsl', {
    onStatus: (next) => (status = next),
    onTrace: () => (traces += 1),
    onAgreement: (score, steps) => (score ? scores.push({ ...score, steps }) : (withdrawnScores += 1)),
    onLanding: (landing) => (landing ? landings.push(landing.distance) : (withdrawn += 1)),
  }, gpu.read);
  t.after(() => session.dispose());
  session.resize(300, 200, 1);

  const play = async (steps: number) => {
    for (let i = 0; i < steps; i++) {
      session.step();
      await turns(1);
    }
    await turns(10);
  };

  session.step();
  session.pick();
  await play(250);
  assert.ok(scores.length > 5 && scores.every((score) => score.exact === 1), 'the same simulation agrees with itself exactly');
  assert.ok(landings.length > 0 && landings.every((distance) => distance < 1e-3), 'and lands where it was foreseen');
  assert.ok(traces > 200);

  // A pixel is asked about: what is told of it is one story, from the particle's move to the ink.
  assert.equal(session.inspect(null), null);
  const report = session.inspect('any')!;
  const laid = report.events.filter(({ particle }) => particle !== null);
  assert.ok(laid.length > 0);
  for (const event of laid) {
    const [moved, placed, coloured] = (['update', 'vertex', 'fragment'] as const).map((stage) => report.trace(event, stage)!);
    const last = (trace: Trace) => trace.values[trace.steps.findLast((step) => trace.values[step].length)!];
    // The vertex shader starts from the very particle that the update left behind.
    const [x, y, age, seed] = last(moved);
    assert.ok(placed.values.some((value) => value.length === 4 && value.every((v, k) => Object.is(v, [x, y, age, seed][k]))));
    assert.ok(last(coloured)[3] > 0);
  }
  assert.equal((await report.gpu)?.length, report.pixels.length);
  assert.deepEqual(session.inspect(report.place)?.events, report.events, 'the same place, the same story');
  session.resize(301, 200, 1);
  session.inspect(null);

  // Frames pass while the context is gone; the GPU neither counts them nor remembers its particles.
  gpu.lose();
  await play(47);
  scores = [];
  gpu.restore();
  await play(65);
  assert.ok(scores.length >= 2 && scores.every((score) => score.exact === 1), 'back in step after the loss');

  // Six hundred more cross a fresh start, which must be invisible.
  await play(600);
  assert.ok(scores.every((score) => score.exact === 1 && score.steps <= 630), JSON.stringify(scores.at(-1)));

  // Two changes of mind at once: the last one counts, whichever finishes first.
  await Promise.all([session.setLanguage('glsl'), session.setLanguage('wgsl')]);
  assert.equal(status!.language, 'wgsl');
  await session.setLanguage('glsl');
  assert.equal(status!.language, 'glsl');

  // Another flow, twice at once and while a reading is on its way: the particles stay, and both sides obey the last.
  scores = [];
  const jet = enact(EXAMPLES[1].body, 'wgsl');
  const stay = session.enact(enact(EXAMPLES[0].body, 'wgsl'));
  assert.deepEqual((await Promise.all([stay, session.enact(jet), play(40)])).slice(0, 2), [false, true], 'the first was overtaken');
  const before = traces;
  await assert.rejects(session.enact(enact('let refuse = p.x;\nreturn refuse;', 'wgsl')), /refused/);
  assert.equal(traces, before, 'and one that the GPU refuses changes nothing');
  await play(120);
  assert.ok(scores.length > 3 && scores.every((score) => score.exact === 1), 'the same flow on both sides');
  await session.setLanguage('wgsl');
  await play(60);
  assert.ok(scores.every((score) => score.exact === 1), 'in the other language, too');
  const told = traces;
  await session.enact(shippedLaw());
  assert.equal(traces, told + 1, 'the listing and the map hear of it at once');
  const old = session.inspect('any')!;
  const mark = old.events.find(({ particle }) => particle !== null)!;
  assert.equal(old.trace(mark, 'update')!.shader, jet.shader.wgsl, 'what moved it is no longer in force, and still explains it');
  assert.ok(old.trace(mark, 'vertex'));
  session.inspect(null);
  await play(60);
  assert.ok(scores.every((score) => score.exact === 1));

  // A slow processor: fewer particles, and no forecast left standing for one that is no longer followed.
  while (status!.picked < PARTICLES / 2) session.pick();
  await play(30);
  [scores, withdrawn, tick] = [[], 0, 100];
  await play(60);
  assert.ok(status!.particles < PARTICLES && status!.picked < status!.particles);
  assert.ok(withdrawn > 0);
  assert.ok(scores.length > 0 && scores.every((score) => score.exact === 1));

  gpu.fail();
  assert.equal(status!.api, null, 'without a GPU the twin carries on alone');
  assert.equal(withdrawnScores, 1, 'and there is no score of what is gone');
  await new Promise((resolve) => setTimeout(resolve, 300)); // Its stand-in is compiled meanwhile.
  const steps = traces;
  assert.ok(session.inspect('any')!.events.length > 0);
  assert.equal(traces, steps, 'there is a picture although nothing has moved on');
  session.resize(280, 190, 1);
  await play(8);
  const alone = session.inspect('any')!;
  assert.ok(alone.events.length > 0);
  assert.deepEqual(await alone.gpu, alone.pixels, 'and what stands in for one draws the picture that the interpreter explains');
});

test('if a flow throws the particles out of the picture, the session says how many', async (t) => {
  browser();
  t.mock.method(Math, 'random', mulberry32(5));
  t.mock.method(performance, 'now', () => 0);
  const gpu = await fakeGpu(mulberry32(6));
  let status: SessionStatus | null = null;
  let inked = 0;
  const session = await createSession(gpu.renderer, canvas, canvas(), 'wgsl', {
    onStatus: (next) => (status = next),
    onTrace: () => {},
    onAgreement: () => {},
    onLanding: () => {},
    // A younger one has no ink that could be seen.
    onReading: (state, particles) => (inked = Array.from({ length: particles }, (_, i) => state[i * 4 + 2]).filter((age) => age > 0.05 && age < 0.95).length / particles),
  }, gpu.read);
  t.after(() => session.dispose());
  session.resize(300, 200, 1);
  const after = async (steps: number) => {
    for (let i = 0; i < steps; i++) {
      session.step();
      await turns(1);
    }
    await turns(10);
    return [status!.leaving, inked];
  };
  const [few, most] = await after(60);
  assert.ok(few < 0.01 && most > 0.8, `${few} leave, ${most} are seen`);
  await session.enact(enact('return snoise(vec3f(p, t)) * 1e6;', 'wgsl'));
  assert.equal(status!.leaving, 0, 'of a flow that has moved nobody yet, nothing is said');
  const [all, none] = await after(60);
  assert.ok(all > 0.9 && none < 0.05, `${all} leave, ${none} are seen`);
  await session.enact(shippedLaw());
  assert.ok((await after(60))[0] < 0.01);
});

test('a field that opens standing still has a past, and changes its ink without moving on', async (t) => {
  browser();
  t.mock.method(Math, 'random', mulberry32(12));
  t.mock.method(performance, 'now', () => 0);
  const gpu = await fakeGpu(mulberry32(11));
  const scores: Array<Agreement & { steps: number }> = [];
  let status: SessionStatus | null = null;
  let painted = () => {};
  const session = await createSession(gpu.renderer, canvas, canvas(), 'wgsl', {
    onStatus: (next) => (status = next),
    onTrace: () => {},
    onAgreement: (score, steps) => void (score && scores.push({ ...score, steps })),
    onLanding: () => {},
    onRepaint: () => painted(),
  }, gpu.read);
  t.after(() => session.dispose());
  session.resize(300, 200, 1);
  const label = { font: '12px monospace', paper: [1, 1, 1] as [number, number, number] };
  session.setTheme({ ink: [0, 0, 1], accent: [0, 0, 1] }, label);
  session.warm();
  await turns(20);
  assert.deepEqual(scores.map(({ exact, steps }) => [exact, steps]), [[1, MEMORY]], 'compared, although it stands still');
  assert.equal(gpu.pictures.length, 0);

  const [{ frame }, { place }] = [status!, session.inspect('any')!];
  const repainted = new Promise<void>((resolve) => (painted = resolve));
  session.setTheme({ ink: [1, 0, 0], accent: [1, 0, 0] }, label);
  await repainted;
  assert.equal(gpu.pictures.length, 1);
  const { pixels, x, y } = session.inspect(place)!;
  const [left, top] = [Math.max(0, Math.min(300 - 11, x - 5)), Math.max(0, Math.min(200 - 11, y - 5))];
  const given = Array.from({ length: 11 }, (_, row) => [...gpu.pictures[0].subarray(((top + row) * 300 + left) * 4, ((top + row) * 300 + left + 11) * 4)]).flat();
  assert.deepEqual(given, [...pixels], 'the GPU is given the picture that the shaders would draw');
  assert.ok(pixels.some((value, i) => value && i % 4 === 0) && pixels.every((value, i) => !value || i % 4 !== 2), 'in the new ink, and with none of the old');
  assert.equal(status!.frame, frame);

  const again = new Promise<void>((resolve) => (painted = resolve));
  session.setTheme({ ink: [0, 1, 0], accent: [0, 1, 0] }, label);
  await again;
  assert.ok(gpu.pictures[1].every((value, i) => i % 4 === 1 || i % 4 === 3 || !value), 'nor is anything left of that the next time');
});
