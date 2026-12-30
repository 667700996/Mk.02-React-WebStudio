import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { easePointer } from '../src/lib/field/pointer.ts';
import { ALONG, carry, derive } from '../src/lib/shader/derive.ts';
import { interpret } from '../src/lib/shader/interpret.ts';
import { load } from '../src/lib/shader/wasm.ts';
import { coarseShader, endless, flowShader, writtenDerivative } from '../src/lib/trace/folds.ts';
import { compileGlsl } from '../src/lib/shader/glsl.ts';
import { compileWgsl } from '../src/lib/shader/wgsl.ts';
import { dropRing } from '../src/lib/trace/ring.ts';
import { uniformsFor, type StepInput } from '../src/lib/trace/twin.ts';
import { mulberry32 } from './support/property.ts';

const DT = 1 / 60;
const resting = { x: 0.5, y: 0.5, strength: 0, vx: 0, vy: 0 };
const moment = (time: number, pointer = resting): StepInput => ({ time, dt: DT, aspect: 1.4, frame: 1, count: 4096, pointer });

/** Drops a ring and carries it for as long as its forecast reaches. */
async function carried(x: number, y: number, seconds: number, start: StepInput) {
  const ring = await dropRing(start, x, y, seconds);
  assert.equal(ring.stretched.toFixed(3), '1.000');
  assert.equal(ring.foretold, null, 'the forecast takes its time');
  const pointer = { ...start.pointer };
  for (let i = 1; i <= Math.round(seconds / DT); i++) {
    easePointer(pointer, false, DT);
    ring.advance({ ...start, time: start.time + i * DT, pointer });
  }
  await ring.forecast;
  assert.ok(Math.abs(ring.age - seconds) < 1e-6);
  return { foretold: ring.foretold!, grown: ring.stretched };
}

test('a ring grows as the derivative foretold', async () => {
  const random = mulberry32(11);
  let most = 0;
  for (let i = 0; i < 16; i++) {
    const { foretold, grown } = await carried(0.15 + 0.7 * random(), 0.15 + 0.7 * random(), 8, moment(40 * random()));
    assert.ok(Math.abs(grown / foretold - 1) < 0.03, `foretold ${foretold}, grown ${grown}`);
    most = Math.max(most, foretold);
  }
  assert.ok(most > 10, `some of them grew a good deal, not only ${most}`);
});

test('what is left of a pointer is part of the forecast', async () => {
  const pointer = { x: 0.5, y: 0.5, strength: 1, vx: 0.4, vy: 0 };
  const { foretold, grown } = await carried(0.5, 0.6, 2, moment(3, pointer));
  const alone = await carried(0.5, 0.6, 2, moment(3));
  assert.ok(Math.abs(grown / foretold - 1) < 0.01, `${foretold} ${grown}`);
  assert.ok(Math.abs(foretold / alone.foretold - 1) > 0.05, 'and it matters here');
});

test('a forecast nobody waits for is given up', async () => {
  const ring = await dropRing(moment(1), 0.5, 0.5, 12);
  ring.forget();
  await ring.forecast;
  assert.equal(ring.foretold, null);
});

test('the picture that GPUs drew shows what the derivative says', async () => {
  const recorded = JSON.parse(readFileSync(new URL('./fixtures/folds.json', import.meta.url), 'utf8')) as {
    source: string; size: [number, number]; steps: number; input: StepInput; devices: { name: string; one: number[]; other: number[]; exponent: number[] }[];
  };
  assert.equal(createHash('sha256').update(flowShader() + coarseShader).digest('hex'), recorded.source, 'the shaders have changed since they were recorded: record them again');
  const { size: [width, height], steps, input } = recorded;
  const particles = width * height;
  const program = await load(carry(endless()), particles);
  // On the CPU the same, one way at a time.
  const [one, other] = [[1, 0], [0, 1]].map((way) => {
    const state = new Float32Array(particles * 4);
    for (let i = 0; i < particles; i++) state.set([((i % width) + 0.5) / width, (Math.floor(i / width) + 0.5) / height, ...way], i * 4);
    const pointer = { ...input.pointer };
    for (let step = 1; step <= steps; step++) {
      easePointer(pointer, false, input.dt);
      const uniforms = uniformsFor('glsl', { ...input, time: input.time + step * input.dt, pointer });
      for (const name in uniforms) program.set(name, uniforms[name]);
      program.state.set(state);
      program.run(0, particles);
      state.set(program.state.subarray(0, state.length));
    }
    return state;
  });
  for (const device of recorded.devices) {
    for (let i = 0; i < particles; i++) {
      const at = i * 4;
      const place = Math.hypot(device.one[at] - one[at], device.one[at + 1] - one[at + 1]);
      assert.ok(place < 5e-4, `${device.name}, pixel ${i}: ${place} apart`);
      // The largest stretch is what no direction exceeds, and one reaches.
      let most = 0;
      for (let k = 0; k < 720; k++) {
        const [cos, sin] = [Math.cos((Math.PI * k) / 720), Math.sin((Math.PI * k) / 720)];
        const x = (one[at + 2] / input.aspect) * cos + other[at + 2] * sin;
        const y = (one[at + 3] / input.aspect) * cos + other[at + 3] * sin;
        most = Math.max(most, Math.hypot(x * input.aspect, y));
      }
      const away = Math.abs(device.exponent[i] - Math.log(most));
      assert.ok(away < 0.02, `${device.name}, pixel ${i}: ${device.exponent[i]} and not ${Math.log(most)}`);
    }
  }
});

test('the derivative on show compiles, and is the one that is run', () => {
  const particle = [0.31, 0.62, 0.2, 0.5].map(Math.fround);
  const run = (shader: ReturnType<typeof endless>, uniforms: Record<string, number[]>) => [...interpret(shader, { uniforms, state: particle, index: 0 }).state];
  const uniforms = { ...uniformsFor('glsl', moment(9)), [ALONG]: [1, 0, 0, 0] };
  const expected = run(derive(endless()), uniforms);
  assert.ok(Math.abs(expected[0]) > 0.5);
  for (const [language, compile] of [['glsl', compileGlsl], ['wgsl', compileWgsl]] as const) {
    const shader = compile(writtenDerivative(language));
    // Written uniforms carry the name of their struct or have lost their dots: match them by their ending.
    const given = Object.fromEntries(shader.uniforms.map(({ name }) => {
      const own = Object.keys(uniforms).find((key) => name.endsWith(key.replace('.', '_')) || name === key)!;
      assert.ok(own, name);
      return [name, uniforms[own as keyof typeof uniforms]];
    }));
    assert.deepEqual(run(shader, given), expected, language);
  }
});
