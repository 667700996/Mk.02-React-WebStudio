/**
 * What makes an edge. The shaders here are written so that the answer is known beforehand: which decision it is, where it falls, and what
 * else flips at the same place without a part in it.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { compileFragment, type Moment } from '../src/lib/shader/fragment.ts';
import type { TraceNode } from '../src/lib/shader/interpret.ts';
import type { Fragment } from '../src/lib/shader/ir.ts';
import { eventOf, findNear, findPairs, LEAST, runAt, tryEdge, type Edge, type Pair } from '../src/lib/trace/edges.ts';
import { createInquiry, type Court, type Inquiry } from '../src/lib/trace/inquiry.ts';
import { SAMPLES } from '../src/lib/trace/samples.ts';

const MOMENT: Moment = { width: 8, height: 6, time: 2.5, frame: 0, pointer: { x: 4, y: 3 } };
const HEAD = 'uniform vec2 u_resolution; uniform float u_time; out vec4 colour;\n';

const settle = (source: string, pair: Pair, moment = MOMENT): Edge => tryEdge(compileFragment(source), moment, pair);

const far = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
/** A pixel and the one to its right. */
const pairAt = (fragment: Fragment, moment: Moment, [x, y]: [number, number]): Pair => ({ from: [x, y], to: [x + 1, y], leap: far(runAt(fragment, moment, [x, y]).colour, runAt(fragment, moment, [x + 1, y]).colour) });

/** The edge between the pixels whose centres lie at 3.5 and 4.5, with x the place of a pixel. */
const across = (body: string, above = '') => {
  const source = `${HEAD}${above}void main() { float x = gl_FragCoord.x; ${body} }`;
  const edge = settle(source, pairAt(compileFragment(source), MOMENT, [3, 2]));
  return { ...edge, texts: edge.causes.map(({ start, end }) => source.slice(start, end).replace(/^\((.*)\)$/, '$1')) };
};

test('every kind of decision is found, by itself and where it falls', () => {
  const cases: Array<[body: string, cause: string, at: number]> = [
    ['colour = vec4(step(3.7, x));', 'step(3.7, x)', 3.7],
    ['if (x > 4.1) colour = vec4(1.0);', 'x > 4.1', 4.1],
    ['colour = vec4(x < 3.9 ? 0.2 : 0.9);', 'x < 3.9', 3.9],
    ['colour = vec4(0.5 * floor(x) - 1.5);', 'floor(x)', 4],
    ['colour = vec4(float(int(x + 0.25)) - 3.0);', 'int(x + 0.25)', 3.75],
    ['colour = vec4(fract(0.5 * x));', 'fract(0.5 * x)', 4],
    ['colour = vec4(mod(x, 2.0) / 2.0);', 'mod(x, 2.0)', 4],
    ['colour = vec4(sign(x - 3.8));', 'sign(x - 3.8)', 3.8],
    ['colour = vec4(round(x - 0.4) - 3.0);', 'round(x - 0.4)', 3.9],
    ['colour = vec4(ceil(x - 0.2) - 4.0);', 'ceil(x - 0.2)', 4.2],
    ['colour = vec4(0.5 + 0.1 * atan(x - 4.0, -1.0));', 'atan(x - 4.0, -1.0)', 4],
    ['colour = vec4(0.5 + 0.1 / (x - 4.1));', '0.1 / (x - 4.1)', 4.1],
    ['colour = vec4(0.5 + 0.5 * clamp(tan(x - 4.1 + 1.5707963), -1.0, 1.0));', 'tan(x - 4.1 + 1.5707963)', 4.1],
    ['colour = vec4(0.5 + 0.5 * normalize(vec2(x - 4.1, 0.0)).x);', 'normalize(vec2(x - 4.1, 0.0))', 4.1],
    ['colour = vec4(faceforward(vec2(1.0), vec2(x - 4.1, 0.0), vec2(1.0, 0.0)).x);', 'faceforward(vec2(1.0), vec2(x - 4.1, 0.0), vec2(1.0, 0.0))', 4.1],
    ['float root = sqrt(4.1 - x); colour = vec4(1.0 - root);', 'sqrt(4.1 - x)', 4.1],
    ['vec2 p = floor(vec2(x + 0.1, x)); colour = vec4(p.x - 3.0);', 'floor(vec2(x + 0.1, x))', 3.9],
  ];
  for (const [body, cause, at] of cases) {
    const { kind, texts, place, apart, leap } = across(body);
    assert.ok(leap >= LEAST, `${body} has no edge to find`);
    assert.deepEqual([kind, texts], ['found', [cause]], body);
    assert.ok(Math.abs(place[0] + 0.5 - at) <= 2 * apart && apart < 1e-6, `${body} at ${place[0] + 0.5}`);
  }
});

test('what only changes fast is no edge', () => {
  for (const body of ['colour = vec4(smoothstep(3.9, 3.95, x));', 'colour = vec4(clamp((x - 4.0) * 5000.0, 0.0, 1.0));', 'colour = vec4(max(0.0, 90.0 * (x - 4.0)));']) {
    const { kind, causes } = across(body);
    assert.deepEqual([kind, causes], ['steady', []], body);
  }
});

test('a decision that flips at the same place without a part in it is not blamed', () => {
  // All three flip where x passes 4. Only the middle one is seen.
  const { texts } = across('float idle = floor(x); bool seen = x >= 4.0; int n = int(x); if (idle + float(n) > 100.0) colour = vec4(0.5); if (seen) colour = vec4(1.0);');
  assert.deepEqual(texts, ['x >= 4.0']);
  // Two leaps that cancel each other: nothing is left to explain.
  assert.equal(across('colour = vec4((floor(x) + fract(x)) / 8.0);').kind, 'steady');
});

test('taking back a decision that other code hung on does not mix up the rest', () => {
  // The first condition decides what runs, and none of it is seen: without it all that follows moves up.
  for (const idle of ['if (x > 4.0) { junk = 1.0; junk += 2.0; }', 'if (x > 4.0) { junk = 1.0; junk += 2.0; } else junk = 3.0;', 'for (int i = 0; i < 9; i++) { if (float(i) > x) break; junk += 1.0; }']) {
    const { texts, causes } = across(`float junk = 0.0; ${idle} if (2.0 * x > 8.0) colour = vec4(1.0);`);
    assert.deepEqual(texts, ['2.0 * x > 8.0'], idle);
    assert.equal(causes[0].type.scalar, 'bool');
    assert.equal(causes[0].here!.length, 1);
    assert.notEqual(causes[0].here![0], causes[0].there[0]);
  }
});

test('what both sides came to is told, and that one side never asked', () => {
  const { causes } = across('colour = vec4(floor(x) - 3.0);');
  assert.deepEqual([causes[0].here, causes[0].there].sort(), [[3], [4]]);
  // Only where the first holds is the second asked, and from there it takes both.
  const both = across('colour = vec4(x >= 4.0 ? (floor(x) > 3.0 ? 0.6 : 0.3) : 0.0);');
  assert.ok(both.causes.every(({ here, there }) => here === null || here[0] !== there[0]));
});

test('what a decision leads to is not taken for the cause', () => {
  const { texts } = across('int cell = int(x); bool late = cell > 3; float shade = late ? 1.0 : 0.0; if (shade > 0.5) colour = vec4(1.0);');
  assert.deepEqual(texts, ['int(x)']);
});

test('a function that comes back to its beginning is a decision only where it does', () => {
  assert.deepEqual(across('if (fract(0.3 * x) > 0.2) colour = vec4(1.0);').texts, ['fract(0.3 * x) > 0.2']);
  assert.deepEqual(across('if (mod(x, 9.0) > 3.7) colour = vec4(1.0);').texts, ['mod(x, 9.0) > 3.7']);
  assert.deepEqual(across('if (atan(x, 1.0) > atan(3.7, 1.0)) colour = vec4(1.0);').texts, ['atan(x, 1.0) > atan(3.7, 1.0)']);
});

test('an edge that takes several decisions names them all, from the side where it takes the fewest', () => {
  // To be bright both must hold, and to be dark it is enough that one fails.
  assert.equal(across('if (x > 4.0 && 2.0 * x > 8.0) colour = vec4(1.0);').causes.length, 1);
  // Here one alone gives a third colour, from either side.
  assert.deepEqual(across('colour = vec4(step(4.0, x), step(8.0, 2.0 * x), 0.0, 1.0);').texts, ['step(4.0, x)', 'step(8.0, 2.0 * x)']);
});

test('many decisions at one place are flipped together, up to a limit', () => {
  const steps = (n: number) => across(`float sum = 0.0; for (int i = 0; i < ${n}; i++) sum += step(4.0, x); colour = vec4(sum / ${n}.0);`);
  assert.deepEqual([steps(20).kind, steps(20).causes.length], ['found', 20]);
  assert.deepEqual([steps(40).kind, steps(40).flipped], ['unknown', 24]);
});

test('a leap that the interpreter does not see is not called steady', () => {
  const source = `${HEAD}void main() { colour = vec4(0.1 * gl_FragCoord.x); }`;
  assert.equal(settle(source, { from: [3, 2], to: [4, 2], leap: 1 }).kind, 'unseen');
  assert.equal(settle(source, { from: [3, 2], to: [4, 2], leap: 0.1 }).kind, 'steady');
});

test('a loop that ends a round later is an edge of its condition', () => {
  const { texts, causes } = across('float way = 0.0; for (int i = 0; i < 9; i++) { if (way > x) break; way += 1.0; } colour = vec4(0.1 * way);');
  assert.deepEqual(texts, ['way > x']);
  assert.notDeepEqual(causes[0].here, causes[0].there);
  // The marcher of the first sample: a ray that has used up its rounds counts as a hit.
  assert.deepEqual(across('float way = 0.0; for (int i = 0; i < 4; i++) { if (way > 7.0) break; way += 0.5 * x; } if (way < 7.25) colour = vec4(1.0);').texts, ['way < 7.25']);
});

test('decisions are turned one at a time, and the verdict holds when it is tried again', () => {
  const [width, height] = [90, 69];
  const moment = { ...MOMENT, width, height };
  let judged = 0;
  for (const { name, source } of [SAMPLES[0], SAMPLES[2]]) {
    const fragment = compileFragment(source);
    const pairs = [14, 34, 50].flatMap((y) => Array.from({ length: width / 2 }, (_, i) => pairAt(fragment, moment, [2 * i, y]))).filter(({ leap }) => leap >= LEAST);
    for (const pair of pairs) {
      const { kind, causes, place, left } = settle(source, pair, moment);
      assert.notEqual(kind, 'unknown', name);
      if (kind !== 'found') continue;
      judged += 1;
      // The colour that all of them give is the other side's; without any one of them it is another.
      const { colour: before, trace } = runAt(fragment, moment, place);
      const nodes = causes.map((cause) => trace.nodes[eventOf(trace, cause)]);
      if (nodes.some((node) => !node)) continue; // One that this side never came to.
      const flip = (left: number) => {
        const turned = new Map<TraceNode, Map<number, readonly number[]>>();
        causes.forEach(({ before, there }, i) => i !== left && turned.set(nodes[i], (turned.get(nodes[i]) ?? new Map()).set(before, there)));
        return runAt(fragment, moment, place, turned).colour;
      };
      const after = flip(-1);
      assert.ok(Math.abs(far(before, after) - left) < 0.15 * left + 0.01, name);
      causes.forEach((_, i) => assert.ok(far(flip(i), after) > 0.05 * left, name));
    }
  }
  assert.ok(judged > 10, `only ${judged} were found`);
});

test('edges are looked for where the colours leap, and not twice in one place', () => {
  const [width, height] = [40, 20];
  /** Dark, with a bright field from `left` on. */
  const picture = (left: number, bright = 1) => Float32Array.from({ length: width * height * 4 }, (_, i) => ((i >> 2) % width >= left ? bright : 0));
  const pairs = findPairs(picture(12), width, height, 4, 2);
  assert.deepEqual(pairs.map(({ from, to }) => [from[0], to[0], from[1] === to[1]]), [[11, 12, true], [11, 12, true]]);
  // One bright pixel where four fields meet leaps to every side, and is one place.
  assert.equal(findPairs(Float32Array.from({ length: width * height * 4 }, (_, i) => Number(i >> 2 === 10 * width + 10)), width, height, 4, 2).length, 1);
  assert.equal(findPairs(picture(12, 0.9 * LEAST), width, height, 4, 2).length, 0);
  // Beyond white there is nothing to see.
  assert.equal(findPairs(picture(0, 9).map((v, i) => v + (i % 8)), width, height, 4, 2).length, 0);
  assert.deepEqual(findNear(picture(12), width, height, [14, 10], 4)?.to[0], 12);
  assert.equal(findNear(picture(12), width, height, [20, 10], 4), null);
  assert.equal(findNear(picture(12), width, height, [-9, 10], 4), null);
});

/** A court that answers when it is told to. */
function slowCourt() {
  const waiting: Array<() => void> = [];
  const seen = { opened: 0, closed: 0, changes: [] as Array<Inquiry | null> };
  const open = (): Court => {
    seen.opened += 1;
    return {
      try: (source, moment, pair) => new Promise((resolve, reject) => waiting.push(() => (source === 'broken' ? reject(new Error('no')) : resolve(tryEdge(compileFragment(source), moment, pair))))),
      close: () => void (seen.closed += 1),
    };
  };
  const answer = async () => {
    waiting.shift()?.();
    await new Promise((done) => setTimeout(done));
  };
  const inquiry = createInquiry(open, (now) => seen.changes.push(now));
  return { seen, answer, inquiry };
}

test('the edges of a picture are tried in turn, and one that is known is not told twice', async () => {
  const [width, height] = [40, 20];
  const moment = { ...MOMENT, width, height };
  const source = `${HEAD}void main() { colour = vec4(step(12.0, gl_FragCoord.x)); }`;
  const picture = Float32Array.from({ length: width * height * 4 }, (_, i) => Number((i >> 2) % width >= 12));
  const { seen, answer, inquiry } = slowCourt();
  void inquiry.start(source, moment, picture, 4, 2);
  assert.deepEqual([seen.changes.at(-1)!.edges.length, seen.changes.at(-1)!.left], [0, 2]);
  await answer();
  assert.deepEqual([seen.changes.at(-1)!.edges.length, seen.changes.at(-1)!.left], [1, 1]);
  await answer();
  assert.deepEqual([seen.changes.at(-1)!.edges.length, seen.changes.at(-1)!.left, seen.opened], [2, 0, 1]);

  const { edges } = seen.changes.at(-1)!;
  /** Points at a place and waits for the answer. */
  const point = async (x: number, y: number) => {
    const found = inquiry.probe(x, y, 4);
    await answer();
    return found;
  };
  assert.equal(await point(13, edges[0].place[1] + 1), edges[0], 'the same edge is given back');
  assert.equal(seen.changes.at(-1)!.edges.length, 2);
  assert.equal(await point(30, 5), null);
  assert.equal((await point(13, 6))!.kind, 'found');
  assert.equal(seen.changes.at(-1)!.edges.length, 3);

  // The answer about a picture that is gone is no answer about the next. Nothing was under way, so the court stays.
  const late = inquiry.probe(13, 14, 4);
  inquiry.stop();
  void inquiry.start(source, { ...moment }, picture, 4, 2);
  await answer();
  assert.equal(await late, null);
  assert.deepEqual([seen.changes.at(-1)!.edges.length, seen.closed], [0, 0]);
});

test('another picture ends the inquiry, and so does a court that fails', async () => {
  const moment = { ...MOMENT, width: 40, height: 20 };
  const picture = Float32Array.from({ length: 40 * 20 * 4 }, (_, i) => Number((i >> 2) % 40 >= 12));
  const source = `${HEAD}void main() { colour = vec4(step(12.0, gl_FragCoord.x)); }`;
  const { seen, answer, inquiry } = slowCourt();
  void inquiry.start(source, moment, picture, 4, 2);
  inquiry.stop();
  assert.deepEqual([seen.changes.at(-1), seen.closed], [null, 1]);
  const before = seen.changes.length;
  await answer();
  assert.equal(seen.changes.length, before, 'an answer that comes too late changes nothing');
  assert.equal(await inquiry.probe(12, 5, 4), null);
  inquiry.stop();
  assert.equal(seen.closed, 1);

  void inquiry.start('broken', moment, picture, 4, 2);
  await answer();
  assert.deepEqual([seen.changes.at(-1)!.failed, seen.changes.at(-1)!.left, seen.opened], [true, 0, 2]);
});
