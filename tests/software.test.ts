import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { pointSize } from '../src/lib/field/backend.ts';
import { firstAttempt, nextAttempt, type Attempt } from '../src/lib/field/attempts.ts';
import { restingPointer } from '../src/lib/field/pointer.ts';
import { straightenFragment } from '../src/lib/field/shaders.ts';
import { createPipeline } from '../src/lib/field/software.ts';
import { createRenderer } from '../src/lib/field/select.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { assemble, imports } from '../src/lib/shader/wasm.ts';
import { enact } from '../src/lib/trace/law.ts';
import { comparePictures, drawingShaders, GRID, replay, type DrawnFrame } from '../src/lib/trace/picture.ts';
import { createTwin, uniformsFor, type StepInput } from '../src/lib/trace/twin.ts';
import { mulberry32 } from './support/property.ts';

const colors = { ink: [0.07, 0.09, 0.13], accent: [1, 0.31, 0] } as { ink: [number, number, number]; accent: [number, number, number] };
const raster = { api: 'wasm', steps: GRID } as const;

const inputAt = (frame: number, aspect: number, count: number): StepInput => ({
  time: 5 + frame / 60, dt: frame % 7 ? 1 / 60 : 1 / 37, aspect, frame, count,
  pointer: { ...restingPointer(), x: 0.4, y: 0.6, strength: (frame % 10) / 10, vx: 0.3, vy: -0.2 },
});

test('without a GPU the field moves and draws what the interpreter does, byte for byte', async () => {
  const random = mulberry32(3);
  // Tall ones have larger points; the last is so narrow that its rows do not fill groups of four.
  for (const [width, height, count] of [[96, 64, 400], [12, 1800, 300], [6, 2700, 200], [7, 5, 64]]) {
    const pipeline = await createPipeline(count);
    const twin = await createTwin('glsl', count);
    // Some start beyond the edge, where OpenGL drops a point whole.
    for (let i = 0; i < count * 4; i++) twin.state[i] = pipeline.state[i] = i % 4 < 2 ? random() * 1.03 - 0.015 : random();
    pipeline.resize(width, height);
    const frames: DrawnFrame[] = [];
    for (let frame = 1; frame <= 25; frame++) {
      const input = inputAt(frame, width / height, count);
      twin.advance(input, 0, count);
      pipeline.move(uniformsFor('glsl', input), count);
      pipeline.draw(count, { dt: input.dt, colors, opacity: 0.16 });
      frames.push({ frame, state: twin.state.slice(), dt: input.dt, width, height, colors, opacity: 0.16 });
    }
    assert.deepEqual(pipeline.state, twin.state);
    const drawn = pipeline.picture.slice();
    const { pixels } = replay(frames, { x: 0, y: 0, width, height }, { x: 0, y: 0 }, 'glsl', raster);
    const { lit, worst } = comparePictures(pixels, drawn);
    pipeline.resize(width, height);
    assert.ok(pipeline.picture.every((value) => !value), 'a new size starts from blank');
    assert.ok(lit > 10, `${width}×${height}: ${lit}`);
    assert.equal(worst, 0, `${width}×${height}, points of ${pointSize(height)}`);
  }
});

test('and so what real GPUs drew', async () => {
  const recorded = JSON.parse(readFileSync(new URL('./fixtures/picture.json', import.meta.url), 'utf8')) as {
    size: [number, number]; particles: number; frames: number; devices: Array<{ name: string; state: string; lit: string }>;
  };
  const [width, height] = recorded.size;
  const { name, state, lit } = recorded.devices.find((device) => device.name.startsWith('Metal') && device.name.endsWith('webgl2'))!;
  const pipeline = await createPipeline(recorded.particles);
  pipeline.state.set(new Float32Array(Uint8Array.from(Buffer.from(state, 'base64')).buffer));
  pipeline.resize(width, height);
  for (let frame = 1; frame <= recorded.frames; frame++) {
    const input = { time: 123.4 + frame / 60, dt: 1 / 60, aspect: width / height, frame, count: recorded.particles, pointer: restingPointer() };
    if (frame > 1) pipeline.move(uniformsFor('glsl', input), recorded.particles);
    pipeline.draw(recorded.particles, { dt: 1 / 60, colors, opacity: 0.16 });
  }
  const theirs = new Uint8Array(width * height * 4);
  const bytes = Buffer.from(lit, 'base64');
  for (let i = 0; i < bytes.length; i += 6) theirs.set(bytes.subarray(i + 2, i + 6), bytes.readUInt16LE(i) * 4);
  const score = comparePictures(pipeline.picture, theirs);
  assert.ok(score.lit > 100);
  assert.ok(score.pixels - score.identical <= score.lit * 0.03, `${name}: ${JSON.stringify(score)}`);
});

test('every colour survives being divided by its alpha and multiplied again', async () => {
  const shader = compileGlsl(straightenFragment, 'fragment');
  const { bytes, at } = assemble({ show: { does: 'paint', shader } }, 4);
  const { memory, show } = (await WebAssembly.instantiate(bytes, imports)).instance.exports as { memory: WebAssembly.Memory; show: (from: number, target: number, end: number) => void };
  const size = 256 * 256 * 4;
  memory.grow(Math.ceil((2 * size) / 65_536));
  const [premultiplied, straight] = [0, size].map((offset) => new Uint8Array(memory.buffer, at.end + offset, size));
  for (let i = 0; i < size / 4; i++) {
    const alpha = i >> 8;
    const colour = Math.min(alpha, i & 255);
    premultiplied.set([colour, alpha - colour, alpha, alpha], i * 4);
  }
  straight.fill(9); // What was there before must go, under blank pixels too.
  show(at.end, at.end + size, at.end + size);
  for (let i = 0; i < size; i++) {
    const alpha = straight[i | 3];
    assert.equal((i & 3) === 3 ? alpha : Math.round((straight[i] * alpha) / 255), premultiplied[i], `byte ${i}`);
  }
});

test('blank paper stays blank under every shader that paints, which is why it may be passed over', () => {
  const { fade } = drawingShaders('glsl');
  // Compiled with a pixel of ink in the same group, so that nothing is passed over.
  for (const shader of [fade, compileGlsl(straightenFragment, 'fragment')]) {
    const { bytes, at } = assemble({ paint: { does: 'paint', shader } }, 4);
    const { memory, paint } = new WebAssembly.Instance(new WebAssembly.Module(bytes), imports).exports as { memory: WebAssembly.Memory; paint: (from: number, target: number, end: number) => void };
    const pixels = new Uint8Array(memory.buffer, at.end, 32);
    pixels.set([200, 200, 200, 255], 4);
    paint(at.end, at.end + 16, at.end + 16);
    assert.deepEqual([...pixels.subarray(16, 20), ...pixels.subarray(24)], Array(12).fill(0));
  }
});

/** A canvas without a GPU, which keeps what it is given, and a renderer on it. */
async function onPaper(t: test.TestContext, capacity: number) {
  const shown: Array<{ data: Uint8ClampedArray; width: number; height: number }> = [];
  globalThis.ImageData = function (data: Uint8ClampedArray, width: number, height: number) {
    return { data: data.slice(), width, height };
  } as unknown as typeof ImageData;
  t.after(() => Reflect.deleteProperty(globalThis, 'ImageData'));
  const canvas = Object.assign(new EventTarget(), {
    width: 300, height: 150,
    getContext: (kind: string) => (kind === '2d' ? { putImageData: (image: (typeof shown)[number]) => shown.push(image), clearRect() {} } : null),
  }) as unknown as OffscreenCanvas;
  t.mock.method(Math, 'random', mulberry32(8));
  const renderer = (await createRenderer(canvas, capacity, 'wasm'))!;
  return { canvas, renderer, shown };
}

test('the renderer without a GPU hands everything it is told to the pipeline, and its picture to the canvas', async (t) => {
  const { canvas, renderer, shown } = await onPaper(t, 300);
  const twin = await createPipeline(300);
  const random = mulberry32(8);
  for (let i = 0; i < 1200; i++) twin.state[i] = random();
  const pointer = { x: 0.3, y: 0.7, strength: 0.9, vx: 0.5, vy: -0.4 };
  const theirs = { ink: [0.9, 0.8, 0.7], accent: [0.2, 0.4, 1] } as typeof colors;
  assert.equal(renderer.api, 'wasm');
  renderer.resize(120, 50);
  renderer.setCount(250);
  renderer.setColors(theirs);
  renderer.setOpacity(0.18);
  twin.resize(120, 50);
  for (let frame = 1; frame <= 40; frame++) {
    const [time, dt] = [7 + frame / 50, frame % 3 ? 0.02 : 0.03];
    const unseen = frame % 4 === 1;
    const took = renderer.frame({ time, dt, pointer, unseen });
    assert.ok(typeof took === 'number' && took >= 0);
    twin.move({ u_time: [time], u_dt: [dt], u_aspect: [2.4], u_pointer: [0.3, 0.7, 0.9], u_pointerVelocity: [0.5, -0.4], u_frame: [frame] }, 250);
    twin.draw(250, { dt, colors: theirs, opacity: 0.18 });
    if (!unseen) assert.deepEqual(shown.at(-1)!.data, twin.shown, `frame ${frame}`);
  }
  assert.equal(shown.length, 30, 'what nobody will see is not shown');
  canvas.dispatchEvent(new Event('contextrestored'));
  assert.deepEqual(shown[30], shown[29], 'a canvas that was lost gets its picture back');
  assert.ok(comparePictures(twin.picture, new Uint8Array(24_000)).lit > 200);
});

test('it keeps its particles and its picture through another size and another flow, and refuses one too heavy', async (t) => {
  const { canvas, renderer, shown } = await onPaper(t, 512);
  const frame = (time: number) => renderer.frame({ time, dt: 1 / 60, pointer: restingPointer() });
  const inkOf = ({ data }: (typeof shown)[number]) => data.reduce((sum, value, i) => sum + (i % 4 === 3 ? value : 0), 0) / data.length;

  renderer.setCount(10_000);
  assert.equal(renderer.count, 512);
  renderer.resize(9000, 4500);
  assert.deepEqual([...renderer.resolution], [4096, 2048]);
  renderer.resize(300.4, 200.6);
  for (let i = 0; i < 40; i++) frame(i / 60);
  assert.deepEqual([canvas.width, canvas.height, shown[39].width, shown[39].height], [300, 201, 300, 201]);
  const ink = inkOf(shown[39]);

  renderer.resize(600, 402);
  assert.equal(canvas.width, 300, 'the canvas keeps the old picture until there is a new one');
  frame(41 / 60);
  assert.equal(canvas.width, 600);
  assert.ok(Math.abs(inkOf(shown[40]) / ink - 1) < 0.2, 'which goes on from the old one');

  // A flow that stands still: the particles stay where they were, so the picture does too.
  const commit = await renderer.prepare(enact('return 1.0;', 'wgsl').source);
  commit();
  frame(42 / 60);
  assert.ok(Math.abs(inkOf(shown[41]) / inkOf(shown[40]) - 1) < 0.15);
  for (let i = 1; i < 60; i++) frame(42 / 60 + i / 60); // By now none of the old ink is left.
  const lit = (at: number) => shown[at].data.map((value, i) => (i % 4 === 3 && value > 20 ? 1 : 0));
  const [then, now] = [lit(40), lit(100)];
  assert.ok(now.reduce((sum, value, i) => sum + (value && then[i]), 0) > 0.7 * now.reduce((sum, value) => sum + value, 0));

  await assert.rejects(renderer.prepare({ wgsl: '', glsl: 'nonsense' }));
  const heavy = Array.from({ length: 88 }, (_, i) => `sin(p.x * ${i}.5 + cos(p.y + t))`).join(' + ');
  await assert.rejects(renderer.prepare(enact(`return (${heavy}) * 0.01;`, 'glsl').source), /too much/);
  assert.ok(frame(43 / 60)! >= 0, 'and nothing has changed');
});

test('a thread without a GPU says so, and only the stand-in is asked for by name', async (t) => {
  const { canvas } = await onPaper(t, 4);
  assert.equal(await createRenderer(canvas, 4), null);
});

test('every way to draw is tried once, in order, and the last is the one without a GPU', () => {
  const [own, page, without] = [{ thread: 'worker' }, { thread: 'main' }, { thread: 'worker', prefer: 'wasm' }];
  const say = (attempt: Attempt | null) => JSON.parse(JSON.stringify(attempt)) as Attempt | null;
  const device = { gpu: true, transfer: true, mainThread: false };
  assert.deepEqual(say(firstAttempt(device)), own);
  assert.deepEqual(say(firstAttempt({ ...device, transfer: false })), page);
  assert.deepEqual(say(firstAttempt({ ...device, mainThread: true, prefer: 'webgl2' })), { thread: 'main', prefer: 'webgl2' });
  assert.deepEqual(say(firstAttempt({ ...device, gpu: false })), without);
  assert.deepEqual(say(firstAttempt({ ...device, mainThread: true, prefer: 'wasm' })), without, 'never on the main thread');
  assert.equal(firstAttempt({ ...device, gpu: false, transfer: false }), null);

  // Whatever goes wrong, and in whatever order, it ends, without trying anything twice.
  const walk = (attempt: Attempt | null, transfer: boolean, seen: string[]): void => {
    if (!attempt) return assert.equal(seen.at(-1) === JSON.stringify(without), transfer, seen.join());
    const name = JSON.stringify(say(attempt));
    assert.ok(!seen.includes(name), `${name} again: ${seen.join()}`);
    const running = attempt.prefer === 'wasm' ? [] : attempt.prefer === 'webgl2' ? ['webgl2' as const] : ['webgpu' as const, 'webgl2' as const];
    for (const failed of [null, ...running]) walk(nextAttempt(attempt, failed, transfer), transfer, [...seen, name]);
  };
  walk(firstAttempt(device), true, []);
  walk(firstAttempt({ ...device, transfer: false }), false, []);
  assert.deepEqual(say(nextAttempt({ thread: 'worker' }, 'webgpu', true)), { thread: 'worker', prefer: 'webgl2' });
  assert.deepEqual(say(nextAttempt({ thread: 'worker' }, null, true)), page);
  assert.deepEqual(say(nextAttempt({ thread: 'worker' }, 'webgl2', true)), without);
});
