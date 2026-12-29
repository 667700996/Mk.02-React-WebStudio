import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { restingPointer } from '../src/lib/field/pointer.ts';
import { fadeFragment, fullscreenVertex, pointsVertex } from '../src/lib/field/shaders.ts';
import { fade, points } from '../src/lib/field/wgsl.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { interpret, type Run } from '../src/lib/shader/interpret.ts';
import { generate } from '../src/lib/shader/wasm.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { comparePictures, drawingShaders, drawingUniforms, explain, GRID, MEMORY, replay, type DrawnFrame } from '../src/lib/trace/picture.ts';
import { createTwin } from '../src/lib/trace/twin.ts';
import { forAll, gen, mulberry32 } from './support/property.ts';

const languages = ['glsl', 'wgsl'] as const;
const hardware = { glsl: { api: 'webgl2', steps: GRID }, wgsl: { api: 'webgpu', steps: GRID } } as const;

/** A frame of a canvas `width` by `height`, with these particles: x, y, age, seed each. */
const frameOf = (state: ArrayLike<number>, frame = 1, width = 32, height = 32): DrawnFrame => ({
  frame,
  state: Float32Array.from(state),
  dt: 1 / 60,
  width,
  height,
  colors: { ink: [0.07, 0.09, 0.13], accent: [1, 0.31, 0] },
  opacity: 0.16,
});
const whole = ({ width, height }: DrawnFrame) => ({ x: 0, y: 0, width, height });
const inkOf = (pixels: Uint8Array) => Array.from({ length: pixels.length / 4 }, (_, i) => i).filter((i) => pixels[i * 4 + 3]);

test('the drawing shaders say the same in both languages, bit for bit', () => {
  const particle = gen.array(gen.float(0, 1), 4, 4);
  forAll(particle, (state) => {
    const frame = frameOf(state);
    const [a, b] = languages.map((language) => {
      const { vertex, fragment } = drawingShaders(language);
      const uniforms = drawingUniforms(language, frame);
      const { outputs } = interpret(vertex, { uniforms, state: frame.state, index: 0, inputs: { vertex: [0] } });
      return { outputs, target: interpret(fragment, { uniforms, inputs: outputs }).outputs.target };
    });
    assert.deepEqual(a.target, b.target);
    // GLSL carries them by name and WGSL by location, in the same order. Placing the point is done differently.
    const carried = (outputs: Run['outputs']) => Object.keys(outputs).filter((slot) => slot !== 'position' && slot !== 'size').map((slot) => outputs[slot]);
    assert.equal(carried(a.outputs).length, 2);
    assert.deepEqual(carried(a.outputs), carried(b.outputs));
  });
  forAll(gen.array(gen.int(0, 255), 4, 4), (bytes) => {
    const frame = frameOf([]);
    const at = () => bytes.map((byte) => Math.fround(byte / 255));
    const [a, b] = languages.map((language) => interpret(drawingShaders(language).fade, {
      uniforms: drawingUniforms(language, frame),
      inputs: { v_uv: [0.5, 0.5], position: [16, 16, 0, 1] },
      texture: { width: 32, height: 32, at },
    }).outputs.target);
    assert.deepEqual(a, b);
  });
});

test('three vertices of the dimming pass cover the whole canvas', () => {
  for (const shader of [compileGlsl(fullscreenVertex, 'vertex'), compileWgsl(fade, 'vertexMain')]) {
    const corners = [0, 1, 2].map((vertex) => interpret(shader, { uniforms: {}, index: vertex, inputs: { vertex: [vertex] } }).outputs.position.slice(0, 2));
    assert.deepEqual(corners, [[-1, -1], [3, -1], [-1, 3]], shader.language);
  }
});

test('a drawing shader is refused where it does not belong', () => {
  const wrong: Array<[() => unknown, RegExp]> = [
    [() => generate(drawingShaders('wgsl').fragment, 4), /Only shaders that move particles/],
    [() => compileGlsl(pointsVertex), /One vec4 in and one vec4 out/],
    [() => compileGlsl(fadeFragment, 'vertex'), /One vec4 in and one vec4 out/],
    [() => compileWgsl(points, 'nobody'), /nobody/],
    [() => compileGlsl('uniform sampler2D u_t; out vec4 c; void main() { c = texture(u_other, vec2(0.0)); }', 'fragment'), /u_other/],
  ];
  for (const [run, message] of wrong) assert.throws(run, message);
});

test('the redrawn picture is the one real GPUs drew', async () => {
  const recorded = JSON.parse(readFileSync(new URL('./fixtures/picture.json', import.meta.url), 'utf8')) as {
    size: [number, number];
    particles: number;
    frames: number;
    devices: Array<{ name: string; state: string; lit: string }>;
  };
  const [width, height] = recorded.size;
  for (const { name, state, lit } of recorded.devices) {
    const language = name.endsWith('webgpu') ? 'wgsl' : 'glsl';
    const twin = await createTwin(language, recorded.particles);
    twin.state.set(new Float32Array(Uint8Array.from(Buffer.from(state, 'base64')).buffer));
    const frames = [frameOf(twin.state, 1, width, height)];
    for (let frame = 2; frame <= recorded.frames; frame++) {
      twin.advance({ time: 123.4 + frame / 60, dt: 1 / 60, aspect: width / height, frame, count: recorded.particles, pointer: restingPointer() }, 0, recorded.particles);
      frames.push(frameOf(twin.state, frame, width, height));
    }
    const theirs = new Uint8Array(width * height * 4);
    const bytes = Buffer.from(lit, 'base64');
    for (let i = 0; i < bytes.length; i += 6) theirs.set(bytes.subarray(i + 2, i + 6), bytes.readUInt16LE(i) * 4);

    const raster = { api: hardware[language].api, steps: name.startsWith('Metal') ? GRID : 16 };
    const ours = replay(frames.slice(-MEMORY), whole(frames[0]), { x: 0, y: 0 }, language, raster).pixels;
    const score = comparePictures(ours, theirs);
    assert.ok(score.lit > 100, name);
    assert.ok(score.pixels - score.identical <= score.lit * 0.03, `${name}: ${JSON.stringify(score)}`);
  }
});

test('a pixel forgets: a full byte is blank within 52 frames, so the start of a replay does not matter', () => {
  const empty = Array.from({ length: 52 }, (_, i) => frameOf([], i + 1, 1, 1));
  const from = (frames: DrawnFrame[]) => replay(frames, whole(empty[0]), { x: 0, y: 0 }, 'wgsl', hardware.wgsl, [255, 255, 255, 255]).pixels;
  assert.deepEqual([...from(empty)], [0, 0, 0, 0]);
  assert.notDeepEqual([...from(empty.slice(1))], [0, 0, 0, 0]);
});

test('a history ends in the colour of the pixel, step by step, and its shares make one', () => {
  const random = mulberry32(7);
  const frames = Array.from({ length: 20 }, (_, i) => frameOf(Array.from({ length: 200 * 4 }, random), i + 1, 16, 16));
  for (const language of languages) {
    const { pixels } = replay(frames, whole(frames[0]), { x: 0, y: 0 }, language, hardware[language]);
    let mixed = 0;
    for (const i of inkOf(pixels).slice(0, 12)) {
      const asked = { x: i % 16, y: Math.floor(i / 16) };
      const { events } = replay(frames, whole(frames[0]), asked, language, hardware[language]);
      events.forEach((event, k) => k && assert.deepEqual(event.before, events[k - 1].after));
      assert.deepEqual([...events.at(-1)!.after], [...pixels.subarray(i * 4, i * 4 + 4)]);
      assert.ok(Math.abs(events.reduce((sum, { share }) => sum + share, 0) - 1) < 1e-9);
      mixed += Number(events.filter(({ particle }) => particle !== null).length > 1);

      // What is shown for an event is what happened in it.
      const event = events.at(-1)!;
      const trace = explain(event, frames.find(({ frame }) => frame === event.frame)!, asked, event.particle === null ? 'fade' : 'fragment', language);
      assert.ok(trace.nodes.length && trace.steps.length);
    }
    assert.ok(mixed > 0, 'some pixel holds the ink of several');
  }
});

test('a centre on an edge belongs to one point only, and a point off the canvas to none in OpenGL', () => {
  // One pixel wide, exactly between two pixels in both directions: its edges run through four centres.
  const frame = frameOf([0.5, 0.5, 0.5, 0.9], 1, 900, 900);
  for (const language of languages) {
    const window = { x: 440, y: 440, width: 20, height: 20 };
    const { pixels } = replay([frame], window, { x: 0, y: 0 }, language, hardware[language]);
    const lit = inkOf(pixels).map((i) => [440 + (i % 20), 440 + Math.floor(i / 20)]);
    assert.ok(lit.length > 0, language);
    const [columns, rows] = [0, 1].map((k) => new Set(lit.map((place) => place[k])).size);
    assert.equal(columns, rows);
    assert.equal(lit.length, columns * rows);
  }
  const outside = frameOf([-0.0005, 0.5, 0.5, 0.9], 1, 900, 900);
  const edge = { x: 0, y: 440, width: 4, height: 20 };
  assert.equal(inkOf(replay([outside], edge, { x: 0, y: 450 }, 'glsl', hardware.glsl).pixels).length, 0);
});

test('comparing pictures counts ink, likeness and the worst channel', () => {
  assert.deepEqual(comparePictures(Uint8Array.of(0, 0, 0, 0, 1, 2, 3, 9), Uint8Array.of(0, 0, 0, 0, 1, 2, 7, 9)), { pixels: 2, lit: 1, identical: 1, worst: 4 });
});
