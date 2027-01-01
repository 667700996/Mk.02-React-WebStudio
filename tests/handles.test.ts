/**
 * Pulling at a picture. The shaders here are such that everyone can work out by hand which number moves what, and how far. And whatever
 * the quick runner is given, it has to come to the interpreter's bits.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { compileFragment, invocationFor, type Moment } from '../src/lib/shader/fragment.ts';
import { interpret } from '../src/lib/shader/interpret.ts';
import { quicken } from '../src/lib/shader/quick.ts';
import { runAt } from '../src/lib/trace/edges.ts';
import { createHand, type Grasp } from '../src/lib/trace/hand.ts';
import { compareHandles, findMovers, pull, takeHold, type Grip } from '../src/lib/trace/handles.ts';
import { typeset, withoutNews } from '../src/lib/trace/listing.ts';
import { loosen, numbersIn, spell, withNumber } from '../src/lib/trace/numbers.ts';
import { overhear } from '../src/lib/trace/overhear.ts';
import { createPuller, type Order, type Reply } from '../src/lib/trace/puller.ts';
import { SAMPLES } from '../src/lib/trace/samples.ts';
import { forAll, gen, mulberry32 } from './support/property.ts';
import { randomShader } from './support/shaders.ts';
import { EVERYTHING } from './support/visitors.ts';

const HEAD = 'uniform vec2 u_resolution; uniform float u_time; out vec4 colour;\n';
const MOMENT: Moment = { width: 120, height: 90, time: 2.5, frame: 7, pointer: { x: 40, y: 30 } };
const texts = [...SAMPLES.map(({ source }) => source), EVERYTHING];

/** Every colour of a picture. */
function pictureOf(source: string, moment = MOMENT) {
  const fragment = compileFragment(source);
  const run = quicken(fragment);
  const colours = new Float32Array(moment.width * moment.height * 4);
  for (let y = 0; y < moment.height; y++) for (let x = 0; x < moment.width; x++) colours.set(run(invocationFor(fragment, moment, x, y)).colour, (y * moment.width + x) * 4);
  return colours;
}
/** Takes hold of a place and finds what moves it. */
function hold(source: string, place: [number, number], moment = MOMENT) {
  const colours = pictureOf(source, moment);
  const grip = takeHold(source, moment, colours, place, 9);
  return { grip: grip!, handles: grip ? compareHandles(grip, source, findMovers(grip, source), colours) : [] };
}
const textOf = (source: string, { start, end }: { start: number; end: number }) => source.slice(start, end);
const along = ({ place, across }: Pick<Grip, 'place' | 'across'>, by: number): [number, number] => [place[0] + by * across[0], place[1] + by * across[1]];

test('the quick runner comes to the interpreter’s bits', () => {
  const same = (source: string, x: number, y: number) => {
    const fragment = compileFragment(source);
    const invocation = invocationFor(fragment, MOMENT, x, y);
    const run = quicken(fragment);
    run(invocationFor(fragment, MOMENT, 119 - x, 89 - y)); // Which must leave nothing behind.
    assert.deepEqual([...run(invocation).colour], [...Object.values(interpret(fragment, invocation).outputs)[0]], source.slice(0, 2000));
  };
  for (const source of texts) for (let i = 0; i < 40; i++) same(source, (i * 37) % 120, (i * 53) % 90);
  // Any program, with the pixel in place of the particle.
  forAll(gen.int(1, 2 ** 31), (seed) => {
    const { glsl } = randomShader(mulberry32(seed));
    const source = glsl
      .replace('in vec4 a_state;\n', '#define a_state (gl_FragCoord * vec4(0.013, 0.021, 1.0, 1.0))\n#define u_scale 1.75\n#define u_offset vec3(0.5, -1.25, 3.0)\n#define u_seed 77u\n')
      .replace(/uniform \w+ u_(?:scale|offset|seed);\n/g, '');
    for (const [x, y] of [[3, 5], [90, 70]]) same(source, x, y);
  }, { runs: 150 });
  // What is left behind by a function that ends early, or says nothing about what it hands back.
  const cases = [
    'void f(float a, out float b) { if (a > 20.0) return; b = a; } void main() { float b = 7.0, c = 5.0; f(1.0, b); f(gl_FragCoord.x, c); colour = vec4(b, c, 0.0, 1.0); }',
    'float f(float a) { float sum; for (int i = 0; i < 4; i++) { if (i == 2) continue; sum += a; if (sum > 60.0) return -1.0; } return sum; } void main() { colour = vec4(f(gl_FragCoord.x), f(f(gl_FragCoord.y)), 0.0, 1.0); }',
    'bool seen(inout float n) { n += 1.0; return n > 2.0; } void main() { float n = 0.0; bool a = gl_FragCoord.x > 9.0 && seen(n); bool b = a || seen(n) || seen(n) || seen(n) || seen(n); colour = vec4(n, a, b, 1.0); }',
    'void main() { vec4 v = vec4(1.0); v.zx = gl_FragCoord.yx; v.w -= 0.5; ivec3 n = -ivec3(v.xyz); colour = vec4(n.zyx, v.w); }',
  ];
  for (const body of cases) for (const x of [3, 21, 60]) same(HEAD + body, x, 11);
});

test('it keeps one expression in view: its first value, and how often it was asked', () => {
  const source = `${HEAD}void main() { float sum = 0.0; for (int i = 2; i < 5; i++) sum += float(i) * 3.0; colour = vec4(sum); }`;
  const fragment = compileFragment(source);
  const start = source.indexOf('float(i) * 3.0');
  const { seen, times } = quicken(fragment, { op: 'binary', start, end: start + 14 })(invocationFor(fragment, MOMENT, 1, 1));
  assert.deepEqual([seen, times], [[6], 3]);
});

test('every number of a text is found, with its sign, and can be another', () => {
  const text = '#version 300 es\n#define R 0.5 // not 0.7\n#define F(a) (a - 1.0)\nfloat a = -2.4; int b = 3 -4; uint c = 7u, d = 0xffu; float e = .5e-3 * -1.; /* 9.0 */ x = v[2] - 3.0; return -1.5;';
  assert.deepEqual(numbersIn(text).map(({ value }) => value), [0.5, 1, -2.4, 3, 4, 7, 0.0005, -1, 2, 3, -1.5]);
  assert.deepEqual(numbersIn(text).map(({ whole }) => whole), [false, false, false, true, true, true, false, false, true, false, false]);
  const written = (index: number, value: number) => withNumber(text, numbersIn(text)[index], value).source.split(/[\n;]/);
  assert.ok(written(0, 2)[1].startsWith('#define R 2.0 //'));
  assert.ok(written(2, 0.25).includes('float a = 0.25'));
  assert.ok(written(4, -4).includes(' int b = 3 -(-4)'));
  assert.ok(written(5, 9).includes(' uint c = 9u, d = 0xffu'));
  assert.ok(written(10, 1e-7).includes(' return 1e-7'));
  const [behind] = numbersIn('return-1.5; a = - /* so */ 2.0;');
  assert.equal(withNumber('return-1.5;', behind, 2).source, 'return 2.0;');
  assert.equal(numbersIn('a = - /* so */ 2.0;')[0].value, 2);
  assert.equal(spell(-0, { whole: false, suffix: '' }), '0.0');
  forAll(gen.record({ pick: gen.int(0, 1000), value: gen.float(-50, 50) }), ({ pick, value }) => {
    for (const source of texts) {
      const numbers = numbersIn(source);
      const index = pick % numbers.length;
      if (numbers[index].whole) continue;
      const changed = withNumber(source, numbers[index], value);
      const again = numbersIn(changed.source);
      // The same numbers in the same order, and only this one is new.
      assert.deepEqual(again.map((one) => one.value), numbers.map((one, i) => (i === index ? value : one.value)));
      assert.deepEqual([changed.literal.start, changed.literal.end], [again[index].start, again[index].end]);
    }
  }, { runs: 30 });
});

test('the number that moves an edge is found, and how fast', () => {
  const disc = `${HEAD}const float RADIUS = 20.0;
void main() {
  vec2 p = gl_FragCoord.xy - vec2(60.0, 45.0);
  colour = length(p) < RADIUS ? vec4(1.0, 0.3, 0.0, 1.0) : vec4(0.1);
}`;
  const { grip, handles } = hold(disc, [81, 44]);
  assert.ok(grip.sharp && Math.abs(grip.place[0] - 79.5) < 0.01, `${grip.place}`);
  assert.deepEqual(handles.map(({ literal }) => textOf(disc, literal)).sort(), ['20.0', '60.0']);
  // It goes out by one pixel for each. The way across is known to a few degrees only.
  for (const { speed } of handles) assert.ok(Math.abs(Math.abs(speed) - 1) < 0.02, `${speed}`);
  // What moves it the same way, up or down, cannot be pulled by.
  const turning = `${HEAD}void main() { float r = 3.0; colour = vec4(gl_FragCoord.x < 40.0 + 200.0 * abs(r - 3.0)); }`;
  assert.deepEqual(hold(turning, [40, 40]).handles.map(({ literal }) => literal.value), [40]);
  // From below, the number that moves it is the other one.
  assert.deepEqual(hold(disc, [60, 24]).handles.map(({ literal }) => textOf(disc, literal)).sort(), ['20.0', '45.0']);
});

test('the number that leaves the rest alone comes first', () => {
  const two = `${HEAD}void main() {
  vec2 p = gl_FragCoord.xy * 1.0;
  float here = step(length(p - vec2(30.0, 45.0)), 14.0);
  float there = step(abs(p.x - 85.0), 20.0) * step(abs(p.y - 45.0), 30.0);
  colour = vec4(max(here, there));
}`;
  const { handles } = hold(two, [44, 45]);
  const names = handles.map(({ literal }) => textOf(two, literal));
  assert.deepEqual([names.slice(0, 2).sort(), names.at(-1)], [['14.0', '30.0'], '1.0']);
  assert.ok(handles[0].disturbs < handles.at(-1)!.disturbs / 2);
});

test('a radius comes before the size of the plane, on whichever side it is held', () => {
  const circle = `${HEAD}void main() {
  vec2 uv = (2.0 * gl_FragCoord.xy - u_resolution) / u_resolution.y;
  colour = vec4(length(uv) < 0.6 ? 1.0 : 0.1);
}`;
  for (const place of [[86, 45], [60, 71], [33, 45], [60, 18]] as [number, number][]) {
    assert.deepEqual(hold(circle, place).handles.map(({ literal }) => literal.value), [0.6, 2]);
  }
});

test('the size of a shape comes before the nought that its distance is compared with', () => {
  const plane = 'vec2 uv = (2.0 * gl_FragCoord.xy - u_resolution) / u_resolution.y;';
  const shaped = (distance: string, rim: string) => `${HEAD}void main() { ${plane} float shape = ${distance}; colour = vec4(vec3(${rim}), 1.0); }`;
  const disc = 'length(uv - vec2(-0.5, 0.0)) - 0.35';
  const [rimmed, rounded] = ['shape < 0.0 ? 0.9 : 0.1', 'smoothstep(0.01, -0.01, shape)'];
  // By a fifth of the unit further out, on the right and at the top, also if the hand is a little beside the soft rim.
  const cases: Array<[source: string, places: [number, number][], first: string, pulled: number]> = [
    [shaped(disc, rimmed), [[53, 45], [37, 61]], '0.35', 0.55],
    [shaped(disc, 'step(0.0, -shape)'), [[53, 45]], '0.35', 0.55],
    [shaped(disc, rounded), [[53, 45], [56, 45], [50, 45], [37, 61]], '0.35', 0.55],
    [shaped('max(abs(uv.x) - 0.5, abs(uv.y) - 0.3)', rimmed), [[82, 45]], '0.5', 0.7],
    // Where nothing but the plane stands behind it, the nought is what says where the edge is.
    [shaped('uv.x', rimmed), [[60, 45]], '0.0', 0.2],
  ];
  for (const [source, places, first, pulled] of cases) {
    for (const place of places) {
      const { grip, handles } = hold(source, place);
      assert.equal(textOf(source, handles[0].literal), first, `${source} at ${place}`);
      const outwards = Math.sign(grip.across[0] + grip.across[1]) * 9;
      const { arrived, literal } = pull(grip, source, handles[0], along(grip, outwards), 0.5);
      assert.ok(arrived && Math.abs(literal.value - pulled) < 0.02, `${source} at ${place}: ${literal.value}`);
    }
  }
  // It is still there to be chosen. And a number that is compared with as a size stays one.
  assert.ok(hold(cases[0][0], [53, 45]).handles.some(({ literal }) => literal.value === 0));
  const glow = shaped('length(uv)', 'smoothstep(0.0, 0.8, shape)');
  assert.equal(textOf(glow, hold(glow, [78, 45]).handles[0].literal), '0.8');
});

test('the rim of something thin is followed, though what lies beyond looks like this side', () => {
  const thin = `${HEAD}void main() { float x = gl_FragCoord.x - 180.0 * (3.0 - 2.8); colour = vec4(x < 0.0 ? 0.4 : x < 2.0 ? 0.9 : 0.3); }`;
  const { handles } = hold(thin, [36, 40], { ...MOMENT, width: 1200 }); // Wide enough for the trial to go right through it.
  assert.deepEqual(handles.map(({ literal }) => literal.value).sort((a, b) => a - b), [2.8, 3, 180]);
  assert.ok(Math.abs(Math.abs(handles.find(({ literal }) => literal.value === 3)!.speed) - 180) < 5);
});

test('what is held comes to the hand, by the shortest number that brings it there', () => {
  const disc = `${HEAD}#define RADIUS 20.0\nvoid main() { colour = vec4(step(length(gl_FragCoord.xy - 45.0), RADIUS)); }`;
  const { grip, handles } = hold(disc, [65, 44]);
  const handle = handles.find(({ literal }) => textOf(disc, literal) === '20.0')!;
  const pulled = pull(grip, disc, handle, along(grip, 7.3 * Math.sign(grip.across[0])), 0.5);
  assert.ok(pulled.arrived && /#define RADIUS 27.0\n/.test(pulled.source), pulled.source);
  // Taken hold of between two pixels, it lies half a pixel's share away from where it was.
  assert.ok(pulled.off < 0.5, `${pulled.off}`);
  // Less than no radius is no disc. It goes as far as it can.
  const lost = pull(grip, disc, handle, along(grip, -30 * Math.sign(grip.across[0])), 0.5);
  assert.equal(lost.arrived, false);
  assert.ok(lost.off < 15, `${lost.off}`); // Of the thirty that were asked for.
  assert.ok(lost.literal.value < 3 && lost.literal.value >= 0, lost.source);
  assert.equal(numbersIn(lost.source)[handle.index].value, lost.literal.value);
  // A line of six pixels follows a hand that goes twenty at once.
  const line = `${HEAD}void main() { colour = vec4(step(abs(gl_FragCoord.x - 43.0), 3.0)); }`;
  const thin = hold(line, [40, 40]);
  const middle = thin.handles.find(({ literal }) => literal.value === 43)!;
  assert.ok(Math.abs(pull(thin.grip, line, middle, [59.5, 40], 0.5).literal.value - 63) < 0.6);
  // What a number does far off is by chance: with 250.0 there is another edge at 62.5.
  const twice = `${HEAD}void main() { float r = 36.0; colour = vec4(gl_FragCoord.x < (r < 200.0 ? min(r, 40.0) : r / 4.0)); }`;
  const near = hold(twice, [36, 40]);
  const first = near.handles.find(({ literal }) => literal.value === 36)!;
  assert.equal(pull(near.grip, twice, first, [38, 40], 0.5).arrived, true);
  assert.equal(pull(near.grip, twice, first, [62, 40], 0.5).arrived, false);
  // How fast it moves is measured anew, as it need not stay the same.
  const square = `${HEAD}void main() { float r = 60.0; colour = vec4(gl_FragCoord.x < 0.01 * r * r); }`;
  const bent = hold(square, [36, 40]);
  const slow = bent.handles.find(({ literal }) => literal.value === 60)!;
  assert.ok(Math.abs(slow.speed - 1.2) < 0.05, `${slow.speed}`);
  assert.ok(Math.abs(pull(bent.grip, square, slow, [63.5, 40], 0.5).speed - 1.4) < 0.05);
  // A whole number stays one.
  const cells = `${HEAD}const int CELLS = 6;\nvoid main() { colour = vec4(step(gl_FragCoord.x, float(CELLS) * 10.0)); }`;
  const held = hold(cells, [59, 40]);
  const whole = held.handles.find(({ literal }) => textOf(cells, literal) === '6')!;
  assert.ok(pull(held.grip, cells, whole, [78, 40], 0.5).source.includes('CELLS = 8;'));
});

test('a hand that hardly moves does not lose what it holds, though the number is only as good as half a pixel', () => {
  const circle = `${HEAD}void main() {
  vec2 uv = (2.0 * gl_FragCoord.xy - u_resolution) / u_resolution.y;
  colour = vec4(length(uv) < 0.6 ? 1.0 : 0.1);
}`;
  let { grip, handles: [handle] } = hold(circle, [86, 45]);
  let text = circle;
  const start = grip.place;
  for (const by of [5.3, 5.4, 5.32, 5.25, 5.3, 5.45, 5.44, 5.2, 5.1, 5.13, 4.9, 4.95, 4.7]) {
    const pulled = pull(grip, text, handle, [start[0] + by, start[1]], 0.5);
    assert.ok(pulled.arrived, `${by}: ${pulled.off}`);
    assert.ok(pulled.off <= 0.5);
    [grip, handle, text] = [{ ...grip, place: pulled.place, across: pulled.across }, { ...handle, speed: pulled.speed }, pulled.source];
  }
});

test('a shade is held where there is no edge, and nothing where all is alike', () => {
  const slope = `${HEAD}void main() { colour = vec4(clamp(0.01 * gl_FragCoord.x - 0.2, 0.0, 1.0)); }`;
  const { grip, handles } = hold(slope, [60, 40]);
  assert.ok(!grip.sharp);
  const handle = handles.find(({ literal }) => textOf(slope, literal) === '0.2')!;
  const { source } = pull(grip, slope, handle, [70, 40], 0.5);
  const [before, after] = ([[slope, 60], [source, 70]] as const).map(([text, x]) => runAt(compileFragment(text), MOMENT, [x, 40]).colour[0]);
  assert.ok(Math.abs(before - after) <= 0.005 + 1e-6, `${before}, ${after}`);
  assert.equal(hold(slope, [5, 40]).grip, null);
  // Of two edges the nearest, but not a faint one beside a strong one.
  const stairs = (step: number) => `${HEAD}void main() { float x = gl_FragCoord.x; colour = vec4(x < 40.0 ? 0.0 : x < 44.0 ? ${step} : 1.0); }`;
  assert.deepEqual([0.12, 0.5].map((step) => Math.round(2 * hold(stairs(step), [40, 40]).grip.place[0]) / 2), [43.5, 39.5]);
});

test('whatever is pulled at, on any sample, an edge that arrives is an edge there', () => {
  const random = mulberry32(5);
  let arrived = 0;
  for (const { name, source } of SAMPLES.filter((one) => one.name === 'The mark' || one.name === 'Three roots')) {
    const colours = pictureOf(source);
    for (let n = 0; n < 40; n++) {
      const found = takeHold(source, MOMENT, colours, [Math.floor(random() * 120), Math.floor(random() * 90)], 12);
      if (!found?.sharp) continue;
      let [grip, text] = [found, source];
      const handle = compareHandles(grip, text, findMovers(grip, text), colours).find(({ literal }) => !literal.whole);
      for (let step = 0; handle && step < 5; step++) {
        const to = along(grip, 1.5);
        const pulled = pull(grip, text, handle, to, 0.25);
        if (!pulled.arrived) break;
        [grip, text] = [{ ...grip, place: to, across: pulled.across }, pulled.source];
        const [a, b] = [-0.25, 0.25].map((by) => runAt(compileFragment(text), MOMENT, along(grip, by)).colour);
        assert.ok(Math.max(...a.map((v, i) => Math.abs(v - b[i]))) > 0.03, `${name} at ${to}`);
        arrived += 1;
      }
    }
  }
  assert.ok(arrived >= 15, `${arrived}`);
});

test('a number that is let loose gives the same picture, also out of a constant', () => {
  for (const source of texts) {
    const fragment = compileFragment(source);
    numbersIn(source).forEach((literal, index) => {
      if (index % 3) return;
      const loose = loosen(source, literal, 'HELD');
      assert.ok(!/\bconst\b/.test(loose.replace(/\/\/.*|\/\*[^]*?\*\//g, '')), 'a constant is left');
      const text = loose.replace(/\bHELD\b/g, `(${spell(literal.value, { whole: literal.whole, suffix: '' })})`);
      const [a, b] = [fragment, compileFragment(text)].map((each) => quicken(each)(invocationFor(each, MOMENT, 50, 41)).colour);
      assert.deepEqual([...b], [...a], loose);
    });
  }
  const constants = 'const vec3 RED = vec3(1.0, 0.0, 0.0), DARK = RED * 0.5; void main() { const float a = 2.0; }';
  const loose = loosen(constants, numbersIn(constants)[0], 'held');
  assert.match(loose, /#define RED \(vec3\(vec3 \( held , 0\.0 , 0\.0 \)\)\)\n#define DARK \(vec3\(RED \* 0\.5\)\)\n/);
  assert.match(loosen('uint a = 7u;', numbersIn('uint a = 7u;')[0], 'held'), /= uint\(held\);/);
  const { source } = SAMPLES[0];
  assert.match(overhear(compileFragment(source), null, numbersIn(source)[8]), /uniform float overheard_held;[^]*overheard_held/);
});

/** A hand on a picture without a GPU, whose thread answers when it is told to. */
function handOn(source: string) {
  const [turned, revised, rested, asked]: [string[], string[], string[], string[]] = [[], [], [], []];
  const waiting: Order[] = [];
  const left: [string, string][] = [];
  let grasp: Grasp | null = null;
  let obey: (order: Order) => void = () => {};
  let text = source;
  const hand = createHand({
    studio: {
      picture: async () => ({ moment: MOMENT, colours: pictureOf(text) }),
      loosen: async (literal) => void asked.push(spell(literal.value, literal)),
      turn: (fragment, literal, ...[, , other]) => void turned.push(`${other ? 'now ' : ''}${textOf(fragment.source, literal)} of ${numbersIn(fragment.source).length}`),
      revise: async (fragment) => void revised.push(fragment.source),
    },
    open: (onReply: (reply: Reply) => void) => {
      obey = createPuller(onReply);
      return { send: (order) => void waiting.push(order), close: () => {} };
    },
    onChange: (next) => (grasp = next),
    onText: (fragment) => (text = fragment.source),
    onRest: (made) => void rested.push(made),
    onLeft: (first, made) => void left.push([first, made]),
  });
  return {
    hand, waiting, turned, revised, rested, asked, left,
    once: () => obey(waiting.shift()!),
    work: () => { while (waiting.length) obey(waiting.shift()!); },
    get grasp() { return grasp as Grasp | null; },
    get text() { return text; },
  };
}
const DISC = `${HEAD}void main() { colour = vec4(step(length(gl_FragCoord.xy - 45.0), 20.0)); }`;
const radiusOf = (text: string) => Number(/, (\S+)\)\)/.exec(text)![1]);

test('the hand sends the newest place only, and what comes back is in force at once', async () => {
  const on = handOn(DISC);
  const taking = on.hand.take(DISC, 65 / 120, 45.5 / 90, 60);
  on.hand.move(70 / 120, 45.5 / 90); // Before it is known what is there.
  await taking;
  on.work();
  assert.equal(on.grasp!.phase, 'held');
  assert.ok(on.text !== DISC, 'the first way was lost');
  on.hand.putBack();
  await on.hand.take(DISC, 65 / 120, 45.5 / 90, 60);
  on.work();
  on.hand.choose(1);
  assert.equal(on.asked.at(-1), '20.0');
  on.turned.length = on.rested.length = 0;
  for (const x of [68, 72, 76]) on.hand.move(x / 120, 45.5 / 90);
  assert.equal(on.waiting.length, 1);
  on.once();
  on.work();
  assert.equal(on.turned.length, 2);
  assert.ok(on.turned.every((each) => each.endsWith(' of 2')), on.turned.join());
  // Where it was held at 65, it now lies at 76: 11 further out, with half a pixel of the page to spare.
  assert.ok(Math.abs(radiusOf(on.text) - 31) <= 1, on.text);
  assert.equal(on.rested.length, 0);
  on.hand.release();
  assert.deepEqual(on.rested, [on.text]);
  on.work();
  on.hand.nudge(-4, 0); // Of the page, on which the picture is half as wide.
  on.work();
  assert.ok(Math.abs(radiusOf(on.text) - 23) <= 1, on.text);
  on.hand.nudge(-20, 0); // Past the middle, where there is no disc left.
  on.work();
  assert.equal(on.grasp!.pulled!.arrived, false);
  assert.ok(on.grasp!.pulled!.off > 5, `${on.grasp!.pulled!.off}`);
  assert.ok(radiusOf(on.text) < 4, on.text);
  const { text } = on;
  on.hand.letGo();
  assert.deepEqual([on.grasp, on.revised.at(-1), on.left], [null, text, [[DISC, text]]]);
  on.hand.putBack(DISC);
  assert.equal(on.text, DISC);
});

test('a number that cannot follow all the way gives its place to one that can', async () => {
  const ring = `${HEAD}void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution) / 28.0;
  float off = abs(length(p) - 1.0) - 0.17;
  colour = vec4(off < 0.0 ? 1.0 : 0.1);
}`;
  const sizes = (text: string) => /length\(p\) - (\S+)\) - (\S+);/.exec(text)!.slice(1).map(Number);
  const on = handOn(ring);
  await on.hand.take(ring, 92.7 / 120, 45.5 / 90, 120);
  on.hand.release();
  on.work();
  assert.equal(numbersIn(ring)[on.grasp!.chosen!].value, 0.17);
  on.hand.nudge(-3, 0);
  on.work();
  assert.ok(sizes(on.text)[0] === 1 && sizes(on.text)[1] < 0.1, on.text);
  // Twice as far as the ring is wide on this side. Its radius goes there, and the width is what it was.
  on.hand.nudge(-9, 0);
  on.work();
  const [radius, width] = sizes(on.text);
  assert.deepEqual([on.grasp!.pulled!.arrived, width, numbersIn(ring)[on.grasp!.chosen!].value], [true, 0.17, 1]);
  assert.ok(Math.abs(28 * (radius + width) - (28 * 1.17 - 12)) < 1, on.text);
  assert.match(on.turned.at(-1)!, /^now 0\.\d+ of /);
  // It goes on with that one, back and forth.
  on.hand.nudge(4, 0);
  on.work();
  assert.ok(sizes(on.text)[1] === 0.17 && sizes(on.text)[0] > radius, on.text);
  assert.doesNotMatch(on.turned.at(-1)!, /now/);
  // But a number that was asked for by name is the one that is turned.
  on.hand.putBack();
  await on.hand.take(ring, 92.7 / 120, 45.5 / 90, 120);
  on.hand.release();
  on.work();
  on.hand.choose(on.grasp!.chosen!);
  on.hand.nudge(-12, 0);
  on.work();
  assert.deepEqual([on.grasp!.pulled!.arrived, sizes(on.text)[0]], [false, 1]);
});

test('it can be put back, and an answer to an earlier hold is not heard', async () => {
  const on = handOn(DISC);
  await on.hand.take(DISC, 65 / 120, 45.5 / 90, 120);
  on.hand.release();
  on.work();
  on.hand.nudge(6, 0);
  on.work();
  assert.ok(on.text !== DISC);
  on.hand.putBack();
  assert.deepEqual([on.text, on.grasp, on.revised.at(-1)], [DISC, null, DISC]);
  await on.hand.take(DISC, 65 / 120, 45.5 / 90, 120);
  on.hand.forget();
  on.work();
  assert.equal(on.grasp, null);
  await on.hand.take(DISC, 65 / 120, 45.5 / 90, 120);
  await on.hand.take(DISC, 45 / 120, 65 / 90, 120);
  while (on.waiting.length > 1) {
    on.once();
    assert.equal(on.grasp!.phase, 'looking');
  }
  on.work();
  assert.ok(on.grasp!.place[1] > 0.6);
  // Where all is alike it says so.
  await on.hand.take(DISC, 45 / 120, 45 / 90, 120);
  on.work();
  assert.equal(on.grasp!.phase, 'nothing');
  const settled = on.revised.length;
  on.hand.letGo();
  assert.equal(on.revised.length, settled);
});

test('only lines with news are drawn again', () => {
  const [a, b] = ['float a = 0.5;\nfloat b = 1.0;', 'float a = 0.5;\nfloat b = 1.25;'].map((text) => typeset(text, { start: text.lastIndexOf(' '), end: text.length - 1 }));
  const lines = withoutNews(b, a);
  assert.ok(lines[0] === a[0] && lines[1] !== a[1]);
  assert.deepEqual(lines[1].find(({ kind }) => kind === 'held')?.text, '1.25');
  assert.deepEqual(typeset('#define R 0.5 // half', { start: 10, end: 13 })[0].map(({ kind, text }) => [kind, text]).slice(0, 2), [['directive', '#define R '], ['held', '0.5']]);
  assert.equal(typeset('a = -2.4;', { start: 4, end: 8 })[0].filter(({ kind }) => kind === 'held').map(({ text }) => text).join(''), '-2.4');
});
