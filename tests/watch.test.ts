import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { easePointer } from '../src/lib/field/pointer.ts';
import { ShaderError } from '../src/lib/shader/lexer.ts';
import { load } from '../src/lib/shader/wasm.ts';
import { enact, EXAMPLES as FLOWS } from '../src/lib/trace/law.ts';
import { createSession, PARTICLES, type Session, type SessionStatus } from '../src/lib/trace/session.ts';
import type { WatchReport } from '../src/lib/trace/search.ts';
import { createTwin, uniformsFor, type StepInput } from '../src/lib/trace/twin.ts';
import { createLookout, EXAMPLES, holdsFor, HORIZON, LONGEST, signed, watchFor, type Sighting } from '../src/lib/trace/watch.ts';
import { mulberry32 } from './support/property.ts';
import { browser, canvas, fakeGpu, randomStates, turns } from './support/session.ts';

const input = (frame: number): StepInput => ({ time: 40 + frame / 60, dt: 1 / 60, aspect: 1.5, frame, count: 512, pointer: { x: 0.4, y: 0.6, strength: 0.8, vx: 1, vy: -2 } });

test('a condition is one line of the shader, in either language, and is refused at the place where it goes wrong', () => {
  for (const { text } of EXAMPLES) for (const language of ['wgsl', 'glsl'] as const) assert.ok(watchFor(text, language).shader.source.includes(`stop = ${text};\n`));
  assert.ok(watchFor('state.w > 0.5 && dot(vec2f(1.0), p) < sim.time', 'wgsl'));
  assert.ok(watchFor('seed > 0.5 && dot(vec2(1.0), p) < u_time', 'glsl'));
  // With another flow in force it is a line of that one's shader.
  assert.ok(watchFor('potential(p, 0.0) > 0.1', 'glsl', enact(FLOWS[0].body, 'wgsl').source.glsl).shader.source.includes('sway'));

  const refused: Array<[string, RegExp]> = [
    ['', /^1:1 /], ['age', /^1:1 .*number/], ['age > ', /^1:6 Something is missing at the end, after >$/], ['length(p', /^1:9 A \) is missing at the end$/], ['velocity.x > 0.1 &&', /^1:20 .*at the end, after &&$/], ['age > 0.5; let x = 1.0', /^1:10 /], ['age > 0.5 // x', /^1:11 /],
    ['nothing > 0.5', /^1:1 /], ['age > 0.5 && speed > 1.0', /^1:14 /], ['age = 0.5', /^1:5 /], ['velocity > vec2f(0.1)', /^1:1 /], ['age > 0.5)', /^1:10 /],
    ['age > 0.5 }', /^1:11 /], ['age > ½', /^1:7 /], ['age > 0.5\n&& true', /^1:10 /], ['   speed > 1.0', /^1:4 /], ['age++ > 0.5', /^1:4 .*only compares/], ['age += 0.5', /^1:5 .*only compares/], ['age = 0.5', /only compares/], ['unit', /number/], ['velocity > vec2f(0.1)', /each component/],
    [`age > 0.${'0'.repeat(LONGEST)}`, /^1:201 .*long/],
  ];
  // Both languages say the same, in words that mean something to whoever wrote only the condition.
  for (const [text, message] of refused) {
    const said = (['wgsl', 'glsl'] as const).filter((language) => language === 'wgsl' || !text.includes('vec2f')).map((language) => {
      try {
        watchFor(text, language);
      } catch (error) {
        assert.ok(error instanceof ShaderError);
        assert.match(error.message, message, `${text}, ${language}`);
        assert.doesNotMatch(error.message, /stop|Expected ;/);
        return error.column;
      }
      return assert.fail(`${text} was let through`);
    });
    assert.equal(new Set(said).size, 1, text);
  }
});

test('asking changes nothing: the particles move as before, and the sign says what the interpreter does', async () => {
  for (const text of ['age > 0.6', 'length(velocity) > 0.1 || outside', 'fract(state.w * 9.0) < unit.x', 'index > 100u && p.y > 0.0', '1.0 < 2.0']) {
    const watch = watchFor(text, 'wgsl');
    const [twin, marked] = await Promise.all([createTwin('wgsl', 512), load(signed(watch.shader), 512)]);
    const start = randomStates(mulberry32(text.length), 512);
    start[4 * 7 + 3] = 0; // The smallest seed there is has a sign, too.
    for (const state of [twin.state, marked.state]) state.set(start);
    twin.advance(input(9), 0, 512);
    for (const [name, value] of Object.entries(uniformsFor('wgsl', input(9)))) marked.set(name, value);
    marked.run(0, 512);
    for (let i = 0; i < 512; i++) {
      const [x, y, age, seed] = marked.state.subarray(i * 4, i * 4 + 4);
      assert.deepEqual([x, y, age, Math.abs(seed)], [...twin.state.subarray(i * 4, i * 4 + 4)]);
      if (i % 8 === 7) assert.equal(Object.is(Math.sign(seed), -1) || Object.is(seed, -0), holdsFor(watch, input(9), start, i), `${text}, particle ${i}`);
    }
  }
});

test('what is foretold is what happens: the frame, the particle, how many and where', async () => {
  const watch = watchFor('fract(age * 12.0 + unit.x * 5.0) < 0.1', 'glsl');
  const [twin, lookout] = await Promise.all([createTwin('glsl', 64), createLookout(watch, 64)]);
  twin.state.set(randomStates(mulberry32(8), 64));
  let now = input(100);
  lookout.start(twin.state, now, true, 64);
  assert.equal(lookout.next, null, 'of the first frame nobody can say that it has just come true');

  let past: boolean[] | null = null;
  let seen = 0;
  for (let step = 0; step < 120; step++) {
    const state = twin.state.slice();
    const holds = Array.from({ length: 64 }, (_, i) => holdsFor(watch, now, state, i));
    assert.deepEqual([...lookout.at(now.frame)!].map(Boolean), holds, `frame ${now.frame}`);
    const fresh = holds.flatMap((each, i) => (each && past && !past[i] ? [i] : []));
    const expected: Sighting | null = fresh.length ? { frame: now.frame, index: fresh[0], count: fresh.length, x: state[fresh[0] * 4], y: state[fresh[0] * 4 + 1] } : null;
    assert.deepEqual(lookout.next, expected);
    if (expected) seen += 1;
    past = holds;
    twin.advance(now, 0, 64);
    now = { ...now, time: now.time + now.dt, frame: now.frame + 1, pointer: { ...now.pointer } };
    easePointer(now.pointer, true, now.dt);
    lookout.next = null;
    lookout.advance();
  }
  assert.ok(seen > 20 && seen < 120, String(seen));
  // Set right at the present, it still knows for whom it held a moment ago.
  const again = lookout.next as Sighting | null;
  lookout.start(twin.state, now, true, 64);
  assert.deepEqual(lookout.next, again);
  lookout.forget(now.frame);
  assert.deepEqual([lookout.at(now.frame - 1), lookout.at(now.frame)?.length, lookout.reach], [undefined, 64, now.frame]);
});

async function session(t: TestContext, late = 0) {
  const { frames } = browser();
  t.mock.method(Math, 'random', mulberry32(12));
  const clock = { at: 0, tick: 0 };
  t.mock.method(performance, 'now', () => (clock.at += clock.tick));
  const gpu = await fakeGpu(mulberry32(11));
  const reports: WatchReport[] = [];
  const seen: { status: SessionStatus | null; traced: string } = { status: null, traced: '' };
  /** What the picture shows now, over the particles. */
  const drawn = { squares: 0, words: '', last: [] as unknown[] };
  let made: Session | null = null;
  const ready = await createSession(gpu.renderer, () => canvas(), canvas((what, given) => {
    if (what === 'clearRect') Object.assign(drawn, { squares: 0, words: '' });
    if (what === 'rect') Object.assign(drawn, { squares: drawn.squares + 1, last: given });
    if (what === 'fillText') drawn.words = String(given[0]);
  }), 'wgsl', {
    onStatus: (next) => (seen.status = next),
    onTrace: ({ shader }) => (seen.traced = shader.source),
    onAgreement: () => {},
    onLanding: () => {},
    onWatch: (report) => reports.push(report),
  }, async (...asked) => {
    const answer = await gpu.read(...asked);
    return answer && { ...answer, frame: answer.frame + (made ? late : 0) };
  });
  made = ready;
  t.after(() => ready.dispose());
  ready.resize(300, 200, 1);
  ready.step();
  /** Plays as the page does, frame by frame, until something stops it. */
  let now = 0;
  const play = async (most: number) => {
    ready.setRunning(true);
    for (let i = 0; i < most && frames.size; i++) {
      const [[handle, callback]] = frames;
      frames.delete(handle);
      callback((now += 17));
      await turns(1);
    }
    await turns(10);
  };
  return { made: ready, reports, seen, drawn, play, clock, frames, gpu };
}

test('the field stops at the very frame that was foretold, and goes on to the next', async (t) => {
  const { made, reports, seen, play } = await session(t);
  made.watch(await createLookout(watchFor('length(p) < 0.003', 'wgsl'), PARTICLES));
  assert.match(seen.traced, /let stop = length/, 'the listing holds the line');
  let last = 0;
  for (let round = 0; round < 3; round++) {
    const { next } = reports.at(-1)!;
    assert.ok(next && next.frame > last, 'known while the field stands still');
    assert.equal(seen.status!.picked, next.index, 'whoever it will be is followed');
    made.pick(round); // Looking at another one meanwhile changes nothing.
    await play(HORIZON + 10);
    const { stopped } = reports.findLast((report) => report.stopped)!;
    assert.deepEqual(stopped!.at, next);
    assert.deepEqual([seen.status!.frame, seen.status!.picked, stopped!.foretold > 0, await stopped!.gpu], [next.frame, next.index, true, true]);
    last = next.frame;
    reports.length = 0;
    made.step(); // One frame by hand, and it looks for the next.
  }
  // Something comes true in every frame, so it is never known before. The GPU is asked all the same.
  made.watch(await createLookout(watchFor('fract(age * 5.0) < 0.5', 'wgsl'), PARTICLES));
  await play(2);
  reports.length = 0;
  await play(2);
  const { stopped } = reports.findLast((report) => report.stopped)!;
  assert.deepEqual([stopped!.foretold, await stopped!.gpu], [0, true]);
  made.watch(null);
  assert.doesNotMatch(seen.traced, /let stop/);
});

test('a lookout starts again when the pointer moves, the size changes or the twin is set right', async (t) => {
  const { made, reports, play, seen, frames } = await session(t);
  const never = await createLookout(watchFor('age > 2.0', 'wgsl'), PARTICLES);
  made.watch(never);
  assert.deepEqual([reports.at(-1)!.ahead, reports.at(-1)!.next, reports.at(-1)!.holding], [HORIZON, null, 0]);
  let starts = 0;
  const start = never.start;
  never.start = (...given) => ((starts += 1), start(...given));
  await play(60);
  assert.equal(starts, 0);
  assert.equal(reports.at(-1)!.ahead, HORIZON, 'as far ahead as before');
  made.point(0.3, 0.3, true);
  await play(1);
  assert.equal(starts, 1);
  made.resize(310, 200, 1);
  await play(1);
  assert.equal(starts, 2);
  // Every ten seconds the twin takes over the GPU’s numbers, also while the field stands still.
  await play(HORIZON - 90);
  made.setRunning(false);
  assert.equal(starts, 2);
  for (let i = 0; i < 90 && !frames.size; i++) {
    made.step();
    await turns(10);
  }
  assert.equal(frames.size, 1);
  await play(2);
  assert.equal(starts, 3);

  // What is foretold is not spoilt by that: it waits until the moment has come.
  made.point(0.3, 0.3, false);
  const due = await createLookout(watchFor(`sim.frame == ${seen.status!.frame + HORIZON - 5}u && index == 5u`, 'wgsl'), PARTICLES);
  made.watch(due);
  made.setRunning(false);
  const { next } = reports.at(-1)!;
  assert.equal(next!.index, 5);
  due.start = () => assert.fail('it was disturbed');
  await play(HORIZON);
  assert.deepEqual(reports.findLast((report) => report.stopped)!.stopped!.at, next);

  // A pointer that rests in the picture gathers strength, and that is known beforehand, too.
  made.point(0.3, 0.3, true);
  made.watch(await createLookout(watchFor('sim.pointer.z > 0.2999 && index == 6u', 'wgsl'), PARTICLES));
  made.setRunning(false);
  const gathered = reports.at(-1)!.next;
  assert.ok(gathered);
  await play(HORIZON);
  assert.deepEqual(reports.findLast((report) => report.stopped)!.stopped!.at, gathered);
});

test('while the field stands still, the picture and the words keep up', async (t) => {
  const { made, reports, drawn, play, frames } = await session(t);
  made.setMarks('place'); // Without the forecast that is shown of any followed particle.
  made.watch(await createLookout(watchFor('age > 0.9', 'wgsl'), PARTICLES));
  const { holding } = reports.at(-1)!;
  assert.ok(holding > 100);
  assert.equal(drawn.squares, holding, 'one mark for each');

  const lookout = await createLookout(watchFor('length(p) < 0.003', 'wgsl'), PARTICLES);
  made.watch(lookout);
  const first = reports.at(-1)!;
  assert.ok(first.next && first.next.frame > 10);
  assert.match(drawn.words, /^here in /);

  // The pointer comes: another future, looked for at once, though nothing moves.
  made.point(first.next.x, first.next.y, true);
  made.point(first.next.x + 0.01, first.next.y, true);
  assert.equal(frames.size, 1);
  const [[handle, look]] = frames;
  frames.delete(handle);
  look(0);
  const { next } = reports.at(-1)!;
  assert.notDeepEqual(next, first.next);
  await play(HORIZON);
  const { stopped } = reports.findLast((report) => report.stopped)!;
  assert.deepEqual(stopped!.at, next);
  assert.equal(drawn.words, 'here, now');
  made.point(0.9, 0.9, true);
  assert.equal(frames.size, 0, 'what is said of the stop stays until the field goes on');

  // No frame is remembered longer than it is needed.
  made.watch(await createLookout(watchFor('age > 2.0', 'wgsl'), PARTICLES));
  made.watch(lookout);
  await play(20);
  const present = lookout.reach - reports.at(-1)!.ahead;
  for (let back = 2; back < 12; back++) assert.equal(lookout.at(present - back), undefined);
  made.setRunning(false);
  assert.notEqual(drawn.words, '');
  made.watch(null);
  assert.deepEqual([drawn.squares, drawn.words], [0, '']);

  // Who dies in that frame is marked where it died, and not where it is now.
  made.watch(await createLookout(watchFor('outside', 'wgsl'), PARTICLES));
  await play(HORIZON * 3);
  assert.deepEqual(reports.findLast((report) => report.stopped)?.stopped!.reborn, true);
  const [x, y] = drawn.last as number[];
  assert.ok(x < 0 || x > 297 || y < 0 || y > 197, `${x}, ${y}`);
});

test('a GPU that is a frame off is not asked for its opinion', async (t) => {
  const { made, reports, play } = await session(t, 1);
  made.watch(await createLookout(watchFor('length(p) < 0.003', 'wgsl'), PARTICLES));
  await play(HORIZON + 10);
  assert.equal(await reports.findLast((report) => report.stopped)!.stopped!.gpu, null);
});

test('a slow processor never lets the present overtake the lookout, and what ends one ends it', async (t) => {
  const { made, reports, seen, play, clock, frames } = await session(t);
  clock.tick = 5; // Every look at the clock takes five milliseconds.
  made.watch(await createLookout(watchFor('age > 2.0', 'wgsl'), PARTICLES));
  assert.equal(frames.size, 1, 'the search goes on in the next frame');
  await play(30);
  assert.ok(reports.every(({ ahead }) => ahead >= 0) && reports.at(-1)!.ahead < HORIZON);
  const slow = await createLookout(watchFor('age > 2.0', 'wgsl'), PARTICLES);
  made.watch(slow);
  clock.tick = 100;
  await play(40);
  assert.ok(seen.status!.particles < PARTICLES);
  assert.ok(slow.at(slow.reach)!.length <= seen.status!.particles, 'who is no longer followed is no longer looked out for');
  clock.tick = 0;
  await made.enact(enact(FLOWS[0].body, 'wgsl')); // Another flow is tried with all of them again.
  const heavy = await createLookout(watchFor('age > 2.0', 'wgsl'), PARTICLES);
  const { advance } = heavy;
  heavy.advance = () => ((clock.at += 20), advance());
  made.watch(heavy);
  await play(40);
  assert.equal(seen.status!.particles, PARTICLES);
  assert.ok(reports.at(-1)!.asked < PARTICLES / 2, 'the condition alone costs too much, so it is asked of fewer');
  assert.equal(heavy.at(heavy.reach)!.length, reports.at(-1)!.asked);
  clock.tick = 5;
  await made.setLanguage('glsl');
  reports.length = 0;
  await play(20);
  assert.equal(reports.length, 0, 'the words of one language mean nothing in the other');
  made.watch(await createLookout(watchFor('age > 2.0', 'glsl'), PARTICLES));
  await play(20);
  assert.ok(reports.length > 0);
  await made.enact(enact(FLOWS[0].body, 'wgsl'));
  reports.length = 0;
  await play(20);
  assert.equal(reports.length, 0, 'and neither does the old flow in a new one');
});
