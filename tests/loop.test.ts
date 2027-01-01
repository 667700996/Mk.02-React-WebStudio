import assert from 'node:assert/strict';
import test from 'node:test';
import type { FieldRenderer, FieldRendererEvent, FrameInput } from '../src/lib/field/backend.ts';
import { tiers } from '../src/lib/field/governor.ts';
import { runField, type Scheduler } from '../src/lib/field/loop.ts';
import type { FieldInit, FromField } from '../src/lib/field/protocol.ts';

/** A renderer that draws nothing and remembers everything. */
function fakeRenderer() {
  const calls = { frames: [] as FrameInput[], resizes: [] as Array<[number, number]>, counts: [] as number[], disposed: 0 };
  let count = 0;
  let resolution: readonly [number, number] = [1, 1];
  let notify: (event: FieldRendererEvent) => void = () => {};
  const renderer: FieldRenderer = {
    api: 'webgpu',
    capacity: tiers[tiers.length - 1].particles,
    gpuTimer: false,
    lost: false,
    watch: (listener) => {
      notify = listener;
    },
    maxDimension: 8192,
    get count() {
      return count;
    },
    get resolution() {
      return resolution;
    },
    setCount: (next) => {
      count = next;
      calls.counts.push(next);
    },
    setColors: () => {},
    setOpacity: () => {},
    resize: (w, h) => {
      resolution = [Math.round(w), Math.round(h)];
      calls.resizes.push([Math.round(w), Math.round(h)]);
    },
    frame: (input) => {
      calls.frames.push(structuredClone(input));
      return null;
    },
    prepare: async () => () => {},
    contents: () => null,
    dispose: () => {
      calls.disposed++;
    },
  };
  return { renderer, calls, notify: (event: FieldRendererEvent) => notify(event) };
}

/** A clock that only moves when told to: each `advance` fires the pending frame callback. */
function fakeScheduler() {
  let now = 0;
  let next = 1;
  const pending = new Map<number, (now: number) => void>();
  const scheduler: Scheduler = {
    request: (callback) => {
      pending.set(next, callback);
      return next++;
    },
    cancel: (handle) => void pending.delete(handle),
    now: () => now,
  };
  return {
    scheduler,
    get scheduled() {
      return pending.size;
    },
    /** Lets time pass without a frame. */
    skip(ms: number) {
      now += ms;
    },
    /** Runs `frames` frames, `interval` ms apart. */
    run(frames: number, interval = 1000 / 60) {
      for (let i = 0; i < frames; i++) {
        now += interval;
        const callbacks = [...pending.values()];
        pending.clear();
        callbacks.forEach((callback) => callback(now));
      }
    },
  };
}

const init: FieldInit = {
  size: { width: 1000, height: 500, dpr: 2 },
  theme: { ink: [0, 0, 0], accent: [1, 0, 0] },
  reducedMotion: false,
  tier: 2,
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

function setup(options: { init?: Partial<FieldInit>; renderer?: FieldRenderer | null } = {}) {
  const fake = fakeRenderer();
  const clock = fakeScheduler();
  const messages: FromField[] = [];
  const controller = runField({} as OffscreenCanvas, { ...init, ...options.init }, (message) => messages.push(message), 'worker', {
    createRenderer: async () => (options.renderer === undefined ? fake.renderer : options.renderer),
    scheduler: clock.scheduler,
  });
  return { controller, messages, clock, calls: fake.calls, notify: fake.notify };
}

test('a flow that is asked for while the field runs is put in force, unless the GPU refuses it or another overtakes it', async () => {
  const { renderer, calls } = fakeRenderer();
  const waiting: { name: string; done: () => void; fail: () => void }[] = [];
  const enacted: string[] = [];
  renderer.prepare = ({ wgsl: name }) => new Promise((done, fail) => waiting.push({ name, done: () => done(() => void enacted.push(name)), fail: () => fail(new Error('no')) }));
  const { controller, messages, clock } = setup({ renderer });
  await flush();
  controller.handle({ type: 'visible', visible: true });
  clock.run(3);
  const ask = (turn: number, name: string) => controller.handle({ type: 'flow', turn, simulation: { wgsl: name, glsl: name } });
  const answers = () => messages.filter((message) => message.type === 'flow').map(({ turn, taken }) => [turn, taken]);

  ask(1, 'first');
  ask(2, 'second');
  waiting[1].done();
  await flush();
  waiting[0].done();
  await flush();
  assert.deepEqual([enacted, answers()], [['second'], [[2, true]]], 'the first came too late');
  ask(3, 'third');
  waiting[2].fail();
  await flush();
  assert.deepEqual([enacted, answers()], [['second'], [[2, true], [3, false]]]);
  clock.run(3);
  assert.equal(calls.frames.length, 6, 'not a frame was lost over it');

  ask(4, 'fourth');
  controller.handle({ type: 'dispose' });
  waiting[3].done();
  await flush();
  assert.deepEqual([enacted.length, answers().length], [1, 2], 'nothing reaches a renderer that is gone');
});

test('messages sent before the backend exists are queued and replayed in order', async () => {
  const { controller, messages, clock, calls } = setup();
  controller.handle({ type: 'resize', size: { width: 800, height: 400, dpr: 1 } });
  controller.handle({ type: 'visible', visible: true });
  assert.equal(calls.resizes.length, 0, 'nothing reaches the GPU before it is ready');

  await flush();
  assert.deepEqual(messages[0], { type: 'ready', api: 'webgpu', gpuTimer: false, capacity: 65_536 });
  // Initial size at tier 2 (scale 1, dpr 2), then the queued resize (dpr 1).
  assert.deepEqual(calls.resizes, [[2000, 1000], [800, 400]]);
  assert.deepEqual(calls.counts, [tiers[2].particles]);

  clock.run(10);
  assert.equal(calls.frames.length, 10);
});

test('a flow from a link runs if this GPU will have it, and the site’s own if not', async () => {
  const simulation = { wgsl: 'a flow', glsl: 'the same' };
  const willing = fakeRenderer();
  let given: unknown;
  let committed = 0;
  willing.renderer.prepare = async (next) => {
    given = next;
    return () => void (committed += 1);
  };
  const taken = setup({ init: { simulation }, renderer: willing.renderer });
  await flush();
  assert.deepEqual([given, committed], [simulation, 1]);
  assert.equal(taken.messages[0].type === 'ready' && taken.messages[0].guest, true);

  const unwilling = fakeRenderer();
  unwilling.renderer.prepare = () => Promise.reject(new Error('no'));
  const refused = setup({ init: { simulation }, renderer: unwilling.renderer });
  await flush();
  assert.deepEqual(refused.messages[0], { type: 'ready', api: 'webgpu', gpuTimer: false, capacity: 65_536 });
  refused.controller.handle({ type: 'visible', visible: true });
  refused.clock.run(3);
  assert.equal(unwilling.calls.frames.length, 3, 'the field goes on');
});

/** Without a GPU, on a processor that needs `cost` ms for a frame at the lowest tier, and twice that for every tier above. */
async function withoutGpu(cost: number, options: Partial<FieldInit> = {}) {
  const { renderer, calls } = fakeRenderer();
  const slow = Object.create(renderer, {
    api: { value: 'wasm' },
    frame: { value: (input: FrameInput) => (renderer.frame(input), cost * 2 ** tiers.findIndex(({ particles }) => particles === renderer.count)) },
  }) as FieldRenderer;
  const field = setup({ init: { tier: 3, ...options }, renderer: slow });
  await flush();
  field.controller.handle({ type: 'visible', visible: true });
  return { ...field, calls };
}

test('without a GPU the field begins at the lowest tier, whatever the device looks like, and leaves half of the processor alone', async () => {
  const quick = await withoutGpu(2);
  assert.deepEqual(quick.calls.counts, [tiers[0].particles]);
  quick.clock.run(3600);
  assert.equal(quick.calls.counts.at(-1), tiers[2].particles, '8 ms is just under half of a frame, and 16 ms would be all of it');
  assert.equal(quick.calls.frames.length, 3600);

  const slow = await withoutGpu(20);
  slow.clock.run(600);
  assert.deepEqual(slow.calls.counts, [tiers[0].particles]);
  assert.ok(slow.calls.frames.length > 190 && slow.calls.frames.length <= 215, `one frame in three, not ${slow.calls.frames.length}`);
});

test('without a GPU, what would be a slide show rests on its last picture, until the page is looked at again', async () => {
  const { controller, clock, calls } = await withoutGpu(100);
  clock.run(1200);
  const drawn = calls.frames.length;
  assert.ok(drawn > 5 && drawn < 40, String(drawn));
  assert.equal(clock.scheduled, 0);
  controller.handle({ type: 'resize', size: { width: 700, height: 500, dpr: 1 } });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(calls.frames.length, drawn + 180, 'a still for the new size');
  controller.handle({ type: 'visible', visible: false });
  controller.handle({ type: 'visible', visible: true });
  clock.run(1200);
  assert.ok(calls.frames.length > drawn + 180);
  assert.equal(clock.scheduled, 0);
});

test('a still without a GPU is one tier up, hides its steps, and motion allowed later starts from there', async () => {
  const { calls, controller, clock } = await withoutGpu(1, { reducedMotion: true });
  assert.deepEqual(calls.counts, [tiers[1].particles]);
  assert.deepEqual(calls.frames.map(({ unseen }) => unseen), [...Array(179).fill(true), false]);
  controller.handle({ type: 'motion', reduced: false });
  clock.run(10);
  assert.ok(calls.frames.slice(180).every(({ unseen }) => !unseen));
  assert.equal(calls.counts.length, 1);
});

test('a still that takes too long is made in fewer steps', async () => {
  const { renderer, calls } = fakeRenderer();
  const clock = fakeScheduler();
  runField({} as OffscreenCanvas, { ...init, reducedMotion: true }, () => {}, 'worker', {
    createRenderer: async () => Object.create(renderer, { frame: { value: (input: FrameInput) => (clock.skip(100), renderer.frame(input)) } }) as FieldRenderer,
    scheduler: clock.scheduler,
  });
  await flush();
  assert.equal(calls.frames.length, 17);
  assert.equal(calls.frames.at(-1)!.unseen, false);
});

test('while the GPU is lost, frames that are on time and empty earn no higher tier', async () => {
  const { renderer, calls } = fakeRenderer();
  const { controller, clock } = setup({ init: { tier: 0 }, renderer: Object.create(renderer, { lost: { value: true } }) as FieldRenderer });
  await flush();
  controller.handle({ type: 'visible', visible: true });
  clock.run(1200);
  assert.deepEqual(calls.counts, [tiers[0].particles]);
});

test('frames run only while visible', async () => {
  const { controller, clock, calls } = setup();
  await flush();
  clock.run(5);
  assert.equal(calls.frames.length, 0, 'not yet visible');

  controller.handle({ type: 'visible', visible: true });
  clock.run(5);
  controller.handle({ type: 'visible', visible: false });
  assert.equal(clock.scheduled, 0, 'stopping cancels the pending frame');
  clock.run(5);
  assert.equal(calls.frames.length, 5);
});

test('reduced motion renders one still and never schedules a frame', async () => {
  const { controller, clock, calls } = setup({ init: { reducedMotion: true } });
  await flush();
  const still = calls.frames.length;
  assert.equal(still, 180);
  assert.ok(calls.frames.every((frame) => frame.pointer.strength === 0 && frame.dt === 1 / 60));

  controller.handle({ type: 'visible', visible: true });
  clock.run(10);
  assert.equal(calls.frames.length, still);
  assert.equal(clock.scheduled, 0);

  // Turning motion back on resumes the loop.
  controller.handle({ type: 'motion', reduced: false });
  clock.run(3);
  assert.equal(calls.frames.length, still + 3);
});

test('a dispose that arrives first still releases the GPU when it lands', async () => {
  const { controller, messages, calls } = setup();
  controller.handle({ type: 'dispose' });
  await flush();
  assert.equal(calls.disposed, 1);
  assert.equal(messages.length, 0);
});

test('no backend at all is reported, not thrown', async () => {
  const { messages } = setup({ renderer: null });
  await flush();
  assert.equal(messages[0].type, 'unsupported');
});

test('sustained slow frames step the tier down and shrink the particle count', async () => {
  const { controller, messages, clock, calls } = setup();
  await flush();
  controller.handle({ type: 'visible', visible: true });
  clock.run(240, 1000 / 24);
  const step = messages.find((message) => message.type === 'tier');
  assert.deepEqual(step, { type: 'tier', tier: 1, reason: 'overrun' });
  assert.ok(calls.counts.includes(tiers[1].particles));
  const stats = messages.filter((message) => message.type === 'stats').at(-1);
  assert.ok(stats?.type === 'stats' && stats.stats.api === 'webgpu' && stats.stats.thread === 'worker');
});

test('the pointer enters in GL space and its influence eases in rather than jumping', async () => {
  const { controller, clock, calls } = setup();
  await flush();
  controller.handle({ type: 'visible', visible: true });
  controller.handle({ type: 'pointer', x: 0.25, y: 0.1, inside: true });
  clock.run(2); // The first frame only starts the clock (dt = 0); the second moves time.
  const first = calls.frames.at(-1)!.pointer;
  assert.equal(first.x, 0.25);
  assert.ok(Math.abs(first.y - 0.9) < 1e-12, 'DOM y is flipped');
  assert.ok(first.strength > 0 && first.strength < 0.1);

  clock.run(120);
  const { strength } = calls.frames.at(-1)!.pointer;
  assert.ok(strength > 0.29 && strength <= 0.31, 'and at rest it stays gentle');

  controller.handle({ type: 'pointer', x: 0.5, y: 0.5, inside: false });
  clock.run(120);
  assert.ok(calls.frames.at(-1)!.pointer.strength < 0.01);
});

test('after dispose, nothing reaches the renderer', async () => {
  const { controller, clock, calls } = setup();
  await flush();
  controller.handle({ type: 'dispose' });
  controller.handle({ type: 'visible', visible: true });
  controller.handle({ type: 'resize', size: { width: 10, height: 10, dpr: 1 } });
  clock.run(5);
  assert.equal(calls.frames.length, 0);
  assert.equal(calls.disposed, 1);
  assert.equal(calls.resizes.length, 1, 'only the initial size');
});

test('under reduced motion, a burst of resizes renders one still, not one per event', async () => {
  const { controller, calls } = setup({ init: { reducedMotion: true } });
  await flush();
  const before = calls.frames.length;
  for (let i = 0; i < 20; i++) controller.handle({ type: 'resize', size: { width: 900 + i, height: 500, dpr: 1 } });
  assert.equal(calls.frames.length, before, 'nothing rendered synchronously');
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(calls.frames.length, before + 180);
  controller.handle({ type: 'dispose' });
});

test('motion turned off mid-visit holds the last frame, and resumes from it', async () => {
  const { controller, clock, calls } = setup();
  await flush();
  controller.handle({ type: 'visible', visible: true });
  clock.run(20);
  controller.handle({ type: 'motion', reduced: true });
  clock.run(20);
  assert.equal(calls.frames.length, 20, 'no still is rendered over the frame on screen');
  assert.equal(clock.scheduled, 0);
  controller.handle({ type: 'motion', reduced: false });
  clock.run(5);
  assert.equal(calls.frames.length, 25);
});

test('a renderer that fails for good ends the loop and says so once', async () => {
  const { controller, messages, clock, calls, notify } = setup();
  await flush();
  controller.handle({ type: 'visible', visible: true });
  clock.run(5);
  notify('failed');
  notify('failed');
  controller.handle({ type: 'resize', size: { width: 10, height: 10, dpr: 1 } });
  clock.run(5);
  assert.equal(calls.frames.length, 5);
  assert.equal(calls.disposed, 1);
  assert.deepEqual(messages.filter((message) => message.type === 'failed'), [{ type: 'failed', api: 'webgpu' }]);
  assert.equal(messages.at(-1)?.type, 'failed', 'no stats follow for a field that is gone');
});

test('a rebuilt context is redrawn when no frame is coming to fill it', async () => {
  const { controller, clock, calls, notify } = setup({ init: { reducedMotion: true } });
  await flush();
  notify('restored');
  assert.equal(calls.frames.length, 360, 'the still, twice');

  controller.handle({ type: 'motion', reduced: false });
  controller.handle({ type: 'visible', visible: true });
  clock.run(3);
  notify('restored');
  assert.equal(calls.frames.length, 363, 'a running loop fills the canvas by itself');
});

test('a rebuilt context whose frames stop arriving is given up; one that keeps drawing is kept', async () => {
  const wait = () => new Promise((resolve) => setTimeout(resolve, 1100));
  const dead = setup();
  const alive = setup();
  await flush();
  for (const field of [dead, alive]) {
    field.controller.handle({ type: 'visible', visible: true });
    field.clock.run(5);
    field.notify('restored');
    field.clock.run(2);
  }
  // The fake clock stands still between frames, so silence has to be told to it.
  dead.clock.skip(1000);
  await wait();
  assert.equal(dead.messages.at(-1)?.type, 'failed');
  assert.ok(alive.messages.every((message) => message.type !== 'failed'));
  alive.controller.handle({ type: 'dispose' });
});
