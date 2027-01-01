/**
 * What is said of a pixel against what exact arithmetic finds in it. Random formulas are asked at many points of every pixel, as
 * fractions: one point that contradicts a verdict would be enough. And evidence that was tampered with has to be turned away.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ABOVE, AT, BELOW, FormulaError, parse } from '../../src/exact/formula/parse.ts';
import { fraction, over, raised, type Fraction } from '../../src/exact/numbers/fraction.ts';
import { createChecker, fills } from '../../src/exact/plot/check.ts';
import { createFloats } from '../../src/exact/plot/floats.ts';
import { frameAround, moved, pixelNear, placeIn, pointAt, widthOf, zoomed } from '../../src/exact/plot/frames.ts';
import { JUMPS, NOWHERE, PARTS, type Frame, type Machine } from '../../src/exact/plot/machine.ts';
import { machinesFor, picture } from '../../src/exact/plot/picture.ts';
import { ALL, always, createSettler, NOTHING, OPEN, PART, type Block, type Box } from '../../src/exact/plot/settle.ts';
import { taped, type Tape } from '../../src/exact/plot/tape.ts';
import { createSampler, mistakes, usualRows } from '../../src/exact/plot/usual.ts';
import { createWholes } from '../../src/exact/plot/wholes.ts';
import { mulberry32 } from '../../src/lib/property.ts';
import { forAll, gen, type Gen } from '../support/property.ts';

const [zero, one] = [fraction(0n), fraction(1n)];
const window = (width: number, height: number, wanted: Fraction, x = zero, y = zero): Frame => frameAround(x, y, wanted, width, height);
const eighth = fraction(1n, 8n);

function draw(text: string, frame: Frame) {
  const tape = taped(text);
  const blocks = new Map<string, Block>();
  const verdicts = new Uint8Array(frame.width * frame.height);
  for (const block of picture(frame, machinesFor(tape, frame))) {
    if (!block) continue;
    blocks.set(`${block.x},${block.y}`, block);
    for (let y = block.y; y < Math.min(frame.height, block.y + block.size); y++) for (let x = block.x; x < Math.min(frame.width, block.x + block.size); x++) verdicts[y * frame.width + x] = block.verdict;
  }
  const counts = [NOTHING, PART, ALL, OPEN].map((verdict) => verdicts.filter((is) => is === verdict).length);
  return { tape, verdicts, counts, blocks: [...blocks.values()] };
}

/** Formulas whose value at a fraction is a fraction, or none. */
const formula: Gen<string> = (r) => {
  const pick = <T,>(...list: T[]) => gen.pick(list)(r);
  const term = (depth: number): string => {
    if (!depth) return pick('x', 'y', 'x', 'y', '1', '2', '0.3');
    const [a, b] = [term(depth - 1), term(gen.int(0, depth - 1)(r))];
    return pick(`(${a} + ${b})`, `(${a} - ${b})`, `(${a})*(${b})`, `(${a})/(${b})`, `(${a})^2`, `|${a}|`, `floor(${a})`, `max(${a}, ${b})`, `min(${a}, ${b})`, `(${a})^3`, `(${a})^-1`, `sign(${a})`, `mod(${a}, 2)`);
  };
  const asked = () => `${term(2)} ${pick('=', '=', '<', '>=', '!=')} ${term(1)}`;
  return r() < 0.7 ? asked() : `${asked()} ${pick('and', 'or')} ${asked()}`;
};

/** Whether the condition holds at a point, by fractions alone. */
const holdsAt = (tape: Tape, x: Fraction, y: Fraction) =>
  always(tape.question, tape.exactly(x, y).map((value) => (!value ? NOWHERE : value.over < 0n ? BELOW : value.over > 0n ? ABOVE : AT)));

test('no point of a pixel ever contradicts what is said of it', () => {
  const frame = window(8, 8, fraction(1n, 2n));
  forAll(formula, (text) => {
    const tape = taped(text);
    for (const machine of [createFloats(tape, frame), createWholes(tape, frame)]) {
      const { pixel } = createSettler(machine);
      for (let place = 0; place < 64; place++) {
        const [column, row] = [place % 8, Math.floor(place / 8)];
        const { verdict } = pixel(column, row, 5);
        if (verdict !== NOTHING && verdict !== ALL) continue;
        // The corners and the middle are where formulas like these have their odd points.
        for (const [across, down] of [[0, 0], [1, 1], [0.5, 0.5], [0.25, 0.75], [1, 0.375], [0, 0.5]]) {
          assert.equal(holdsAt(tape, ...pointAt(frame, column + across, row + down)), verdict === ALL, `${text} at ${column + across}, ${row + down}`);
        }
      }
    }
  }, { runs: 100 });
});

/** Formulas with every function there is, of which a processor knows the value only nearly. */
const anything: Gen<string> = (r) => {
  const pick = <T,>(...list: T[]) => gen.pick(list)(r);
  /** Nought at the same point, above the line and below it. */
  const gap = () => {
    const at = pick('x', 'y', '(x − 0.7)', '(2y + 1)');
    const nought = () => pick('#', '#²', '#³', 'sin(#)', 'tan(2·#)', '(exp(#) − 1)', '(1 − cos(#))', '(# − sin(#))', 'atan(#)', '|#|', '(sqrt(1 + #) − 1)', 'ln(1 + #)', '(# − #²)', 'max(#, #²)', 'floor(#)').replaceAll('#', at);
    return `(${nought()})/(${nought()})`;
  };
  const term = (depth: number): string => {
    if (!depth) return pick('x', 'y', 'x', 'y', '1', '0.7', 'π');
    if (r() < 0.15) return gap();
    const [a, b] = [term(depth - 1), term(gen.int(0, depth - 1)(r))];
    const name = pick('sin', 'cos', 'tan', 'exp', 'ln', 'sqrt', 'cbrt', 'atan', 'asin', 'tanh', 'abs', 'sign', 'floor', 'ceil');
    return pick(`${name}(${a})`, `${name}(${a})`, `${name}(${a})`, `(${a} + ${b})`, `(${a} − ${b})`, `(${a})·(${b})`, `(${a})/(${b})`, `(${a})²`, `(${a})^(${b === '0' ? 'x' : `x/2 + ${b}`})`, `max(${a}, ${b})`, `min(${a}, ${b})`, `mod(${a}, ${b})`);
  };
  return `${term(2)} ${pick('=', '=', '=', '<', '>=')} ${term(2)}`;
};

function isReadable(text: string): boolean {
  try {
    return !!parse(text);
  } catch (error) {
    if (error instanceof FormulaError) return false;
    throw error;
  }
}

/**
 * A witness that shares no arithmetic with either machine: the functions of the processor. It cannot prove anything, but where it finds a
 * value far from zero, that value has the sign that it says.
 */
test('the processor, asked at random points, contradicts no verdict and finds no jump where a line was proven', () => {
  const [size, wanted] = [4, fraction(9n, 8n)];
  const frame = window(size, size, wanted);
  const step = Number(widthOf(frame).over) / Number(widthOf(frame).under) / PARTS;
  const [firstX, firstY] = pointAt(frame, 0, 0).map((value) => Number(value.over) / Number(value.under));
  let seen = 0;
  forAll(gen.record({ text: anything, seed: gen.int(1, 1e6) }), ({ text, seed }) => {
    // Zero to a power that changes cannot be read, and some of these come to that.
    if (!isReadable(text)) return;
    const tape = taped(text);
    const sample = createSampler({ ...tape, asked: Array.from({ length: tape.bare }, (_, at) => ({ at, alongX: -1, alongY: -1 })) });
    const random = mulberry32(seed);
    /** What is asked about at one point. The processor goes on counting with one over zero, and there it is no witness. */
    const at = (u: number, v: number) => {
      const all = sample(firstX + u * step, firstY - v * step);
      return tape.asked.map(({ at }) => (all.some((value) => Math.abs(value) === Infinity) ? 0 : all[at]));
    };
    const machines = [createFloats(tape, frame), createWholes(tape, frame, 200)];
    const accepts = createChecker(machines[1]);
    // Where pixels meet the numbers are round, and there a machine that is off by next to nothing would be off.
    for (let place = 0; place < (size + 1) ** 2; place++) {
      const [u, v] = [(place % (size + 1)) * PARTS, Math.floor(place / (size + 1)) * PARTS];
      const [one, other] = machines.map((machine) => createSettler(machine).signsAt([u, v]));
      one.forEach((signs, term) => assert.ok(signs & other[term] & ~JUMPS, `${text} at ${u / PARTS}, ${v / PARTS}: the machines contradict each other`));
    }
    for (const machine of machines) {
      const { pixel } = createSettler(machine);
      for (let place = 0; place < size * size; place++) {
        const block = pixel(place % size, Math.floor(place / size), 5);
        const { x, y, verdict, evidence } = block;
        // The slow machine has nothing to say to its own proofs.
        assert.ok(machine === machines[1] || verdict === OPEN || accepts(block), `${text} in pixel ${x}, ${y}: the second look refuses a proof`);
        for (let i = 0; i < 3 && (verdict === NOTHING || verdict === ALL); i++) {
          const values = at((x + random()) * PARTS, (y + random()) * PARTS);
          if (values.some((value) => Math.abs(value) < 1e-5)) continue;
          const holds = always(tape.question, values.map((value) => (value < 0 ? BELOW : value > 0 ? ABOVE : NOWHERE)));
          assert.equal(holds, verdict === ALL, `${text} in pixel ${x}, ${y}`);
          seen += 1;
        }
        if (evidence.kind !== 'between') continue;
        // Halfway again and again to where the sign changes: there the two sides have to come together.
        let [one, other]: (readonly number[])[] = [...evidence.points];
        const [first, last] = [at(one[0], one[1]), at(other[0], other[1])];
        const term = first.findIndex((value, of) => value * last[of] < 0);
        for (let i = 0; i < 40 && term >= 0; i++) {
          const middle = [(one[0] + other[0]) / 2, (one[1] + other[1]) / 2];
          if (at(middle[0], middle[1])[term] < 0 === first[term] < 0) one = middle;
          else other = middle;
        }
        const [a, b] = term < 0 ? [0, 0] : [one, other].map(([u, v]) => at(u, v)[term]);
        assert.ok(Math.abs(a - b) < 1e-3, `${text} in pixel ${x}, ${y}: from ${a} to ${b} at once`);
        seen += 1;
      }
    }
  });
  assert.ok(seen > 2500, `${seen} were seen`);
});

test('a sign is a jump, and what is written with one is drawn as what it means', () => {
  const frame = window(64, 64, eighth);
  const counts = (text: string) => draw(text, frame).counts;
  const disc = draw('x^2 + y^2 < 9', frame).verdicts;
  for (const text of ['sign(x^2 + y^2 − 9) < 0', 'sign(x^2 + y^2 − 9) = −1', 'sign(9 − x^2 − y^2) > 0.5']) assert.deepEqual(draw(text, frame).verdicts, disc, text);
  // The line x = 0 lies between two columns.
  assert.deepEqual(counts('sign(x) = 0'), [62 * 64, 2 * 64, 0, 0]);
  assert.deepEqual(counts('sign(x)^2 = 1'), [0, 2 * 64, 62 * 64, 0]);
  assert.deepEqual(counts('sign(x) = 0.5'), [64 * 64, 0, 0, 0]);
  assert.equal(counts('y = x/|x|')[OPEN], 0);
  assert.deepEqual(counts('sqrt(x^2) = x'), [31 * 64, 64, 32 * 64, 0]);
  assert.equal(counts('|x| + |y| = |x + y|')[OPEN], 0);
});

test('what cannot be settled costs little, and never keeps others waiting', () => {
  for (const text of ['sqrt(x^2 + 2x + 1) = x + 1', 'sqrt(x)^2 = |x|', 'atan(x) + atan(1/x) = π/2']) {
    const tape = taped(text);
    const frame = window(256, 256, eighth, fraction(9n));
    let steps = 0;
    for (const block of picture(frame, machinesFor(tape, frame))) steps += 1 + Number(!!block && block.verdict !== OPEN);
    assert.ok(steps < 3000, `${text}: ${steps} steps`);
  }
});

test('all evidence convinces the second machine, and is refused for another verdict', () => {
  const frame = window(48, 48, fraction(1n, 6n));
  const texts = ['x^2 + y^2 = 9', 'y = tan(x)', 'y = floor(x)', 'x^y = y^x', 'sin(x y) > cos(x) + 1/y', 'y = x sin(1/x)', 'ln(x) = y or sqrt(y) < x/2', '|x| + |y| <= 3 and x != y', 'exp(x) = cbrt(y)', 'atan(y/x) = 1', '(x^2 + y^2)^2 = 9 (x^2 − y^2)', 'asin(x) = y', 'sign(x y) = x/2', 'acos(x) > atan(y)'];
  for (const text of texts) {
    const { tape, blocks } = draw(text, frame);
    const check = createChecker(createWholes(tape, frame, 160));
    for (const block of blocks) {
      if (block.verdict === OPEN) continue;
      assert.ok(check(block), `${text}: ${JSON.stringify(block)}`);
      for (const verdict of [NOTHING, PART, ALL]) assert.equal(check({ ...block, verdict }), verdict === block.verdict);
    }
  }
});

test('evidence with a gap, a point elsewhere or ends on the same side is no evidence', () => {
  const frame = window(32, 32, eighth);
  const { tape, blocks } = draw('y = x^2', frame);
  const check = createChecker(createFloats(tape, frame));
  const found = (kind: Block['evidence']['kind'], verdict: number) => blocks.find((block) => block.evidence.kind === kind && block.verdict === verdict && (kind !== 'boxes' || block.size > 1))!;
  const empty = found('boxes', NOTHING);
  const [x, y] = [empty.x * PARTS, empty.y * PARTS];
  assert.ok(check(empty));
  assert.ok(!check({ ...empty, evidence: { kind: 'boxes', boxes: [] } }));
  assert.ok(!check({ ...empty, evidence: { kind: 'boxes', boxes: [[x, y, x + PARTS, y + PARTS]] } }));
  assert.ok(!check({ ...empty, evidence: { kind: 'open' } }));
  const between = found('between', PART);
  assert.ok(between.evidence.kind === 'between');
  const { box, points: [first, last] } = between.evidence;
  assert.ok(check(between) && check({ ...between, evidence: { kind: 'between', box, points: [last, first] } }));
  assert.ok(!check({ ...between, evidence: { kind: 'between', box, points: [first, first] } }));
  assert.ok(!check({ ...between, x: between.x + 1 }), 'another pixel');
  assert.ok(!check({ ...between, evidence: { kind: 'point', point: first } }), 'a point beside the line');
});

test('boxes fill a square only without a gap and without lying on each other', () => {
  const square: Box = [0, 0, 8, 8];
  forAll(gen.array(gen.int(0, 9), 1, 12), (cuts) => {
    let boxes: Box[] = [square];
    for (const cut of cuts) {
      const [[l, t, r, b]] = boxes.splice(cut % boxes.length, 1);
      const [u, v] = [(l + r) / 2, (t + b) / 2];
      boxes.push([l, t, u, v], [u, t, r, v], [l, v, u, b], [u, v, r, b]);
    }
    assert.ok(fills(boxes, square));
    assert.ok(!fills(boxes.slice(1), square));
    // The area is right, and still there is a gap.
    const [large, ...rest] = [...boxes].sort((a, b) => b[2] - b[0] - (a[2] - a[0]));
    assert.ok(!fills([...rest, [large[0] + 0.5, large[1], large[2] + 0.5, large[3]]], square));
    boxes = [...boxes, boxes[0]];
    assert.ok(!fills(boxes, square));
  });
});

test('what is known of a formula is what is found', () => {
  const only = (text: string, frame = window(64, 64, eighth)) => draw(text, frame).counts;
  // A point: the four pixels that meet in it.
  assert.deepEqual(only('x^2 + y^2 = 0'), [64 * 64 - 4, 4, 0, 0]);
  assert.deepEqual(only('x^2 + y^2 < 0'), [64 * 64, 0, 0, 0]);
  assert.deepEqual(only('sin(x)^2 + cos(x)^2 >= 0'), [0, 0, 64 * 64, 0]);
  // One over x never comes to zero, however far below the smallest float it falls.
  assert.deepEqual(only('1/x = 0'), [64 * 64, 0, 0, 0]);
  assert.deepEqual(only('exp(x − 800) = 0'), [64 * 64, 0, 0, 0]);
  // What stands above the line and below it cannot be what makes the quotient zero.
  for (const text of ['x^2/x = 0', 'x/(x y) = 0', '(x y)^3/(x^2 y) = 0']) assert.deepEqual(only(text), [64 * 64, 0, 0, 0], text);
  assert.deepEqual(only('x y/x = 0'), only('y = 0 and x != 0'));
  // Beside the poles of the tangent nothing is drawn that is no part of its curve: each column is crossed once.
  const { verdicts } = draw('y = tan(x)', window(64, 64, eighth));
  const height = (x: number) => Math.tan((x - 32) / 8) * 8;
  for (let x = 0; x < 64; x++) {
    const rows = [...Array(64).keys()].filter((y) => verdicts[y * 64 + x] === PART);
    const [low, high] = [32 - height(x + 1), 32 - height(x)];
    if (low <= high) assert.ok(rows.every((y) => y + 1 >= low - 1e-9 && y <= high + 1e-9), `column ${x}`);
    else assert.ok(rows.every((y) => y + 1 >= low - 1e-9 || y <= high + 1e-9), `column ${x}, with a pole`);
  }
});

test('a line that passes a pixel hundreds of times is found in it, and one that is only wanted in part ends there', () => {
  const { counts } = draw('sin(900 x) = y', window(32, 32, fraction(1n, 20n)));
  assert.deepEqual(counts, [0, 32 * 32, 0, 0]);
  // Between the last two edges nothing else is left to be seen.
  assert.equal(draw('exp(sin(x) + cos(y)) = sin(exp(x + y))', window(32, 32, eighth, fraction(4n), fraction(4n))).counts[OPEN], 0);
  const frame = window(64, 64, eighth);
  const [circle, arc] = ['x^2 + y^2 = 4', 'x^2 + y^2 = 4 and y > x/2'].map((text) => draw(text, frame).verdicts);
  const kept = arc.filter((verdict) => verdict === PART).length;
  assert.ok(arc.every((verdict, at) => verdict === NOTHING || (verdict === PART && circle[at] === PART)));
  assert.ok(Math.abs(kept - circle.filter((verdict) => verdict === PART).length / 2) <= 3, `${kept} of the circle`);
});

test('the usual way is caught where it is known to be wrong', () => {
  const wrong = (text: string, wanted = eighth) => {
    const frame = window(64, 64, wanted);
    const { verdicts } = draw(text, frame);
    const usual = Uint8Array.from([...usualRows(taped(text, true), frame, 0, 64)].flatMap((row) => [...row]));
    return mistakes(usual, verdicts, 64, 64);
  };
  const { extra, missed } = wrong('y = tan(x)');
  assert.ok(extra > 50 && missed === 0, 'poles drawn as lines');
  assert.ok(wrong('y = floor(x)', fraction(3n, 32n)).extra > 20, 'jumps drawn as lines');
  assert.ok(wrong('(x^2 + y^2 − 4)^2 = 0.00001').missed > 20, 'a thin ring that is not drawn');
  assert.deepEqual([wrong('x^2 + y^2 = 4').extra, wrong('x^2 + y^2 = 4').missed], [0, 0]);
});

test('down to a pixel of 10^-60 a circle stays a line that is drawn without a gap', () => {
  const at = [fraction(3n, 5n), fraction(4n, 5n)] as const;
  for (const depth of [3, 12, 30, 60]) {
    const frame = window(64, 64, raised(fraction(10n), -depth), ...at);
    const { verdicts, counts } = draw('x^2 + y^2 = 1', frame);
    assert.equal(counts[OPEN], 0);
    // It falls by three for every four it goes to the right here, so each column has one or two pixels of it.
    for (let x = 0; x < 64; x++) {
      const rows = [...Array(64).keys()].filter((y) => verdicts[y * 64 + x] === PART);
      assert.ok(rows.length >= 1 && rows.length <= 3 && rows.every((y) => Math.abs(y + 0.5 - (32 + (x + 0.5 - 32) * 0.75)) < 2.5), `10^-${depth}, column ${x}: ${rows}`);
    }
  }
});

test('both machines keep the true value between their ends', () => {
  const frame = window(16, 16, fraction(1n, 3n));
  const place = gen.record({ text: formula, left: gen.int(0, 15), top: gen.int(0, 15), size: gen.pick([1, 64, 1024, PARTS]), u: gen.int(0, 4), v: gen.int(0, 4) });
  forAll(place, ({ text, left, top, size, u, v }) => {
    const tape = taped(text);
    const [x, y] = [left * PARTS, top * PARTS];
    const exact = tape.exactly(...pointAt(frame, (x + (size * u) / 4) / PARTS, (y + (size * v) / 4) / PARTS));
    for (const machine of [createFloats(tape, frame), createWholes(tape, frame)]) {
      const covers = (how: string) => exact.forEach((value, term) => {
        const sign = !value ? NOWHERE : value.over < 0n ? BELOW : value.over > 0n ? ABOVE : AT;
        assert.ok(machine.signs(term) & sign, `${text}: ${how}`);
      });
      machine.look(x, y, x + size, y + size);
      covers('looked at');
      machine.sharpen();
      covers('sharpened');
      machine.fork();
      covers('by cases');
    }
  }, { runs: 1500 });
});

test('a window moves and zooms without ever rounding a corner', () => {
  const wanted = gen.record({ x: gen.int(-1e6, 1e6), power: gen.int(-90, 8), digits: gen.int(128, 255), factor: gen.pick([0.5, 0.8, 1.05, 1.3, 2, 7]), across: gen.int(0, 64), down: gen.int(0, 48) });
  forAll(wanted, ({ x, power, digits, factor, across, down }) => {
    const step = widthOf({ digits, power });
    assert.deepEqual(pixelNear(step), { digits, power });
    const frame = window(64, 48, step, fraction(BigInt(x), 7n), fraction(1n));
    assert.deepEqual(moved(moved(frame, 5, -3), -5, 3), frame);
    const next = zoomed(frame, factor, across, down);
    const [now, before] = [pointAt(next, across, down), pointAt(frame, across, down)];
    now.forEach((value, i) => {
      const apart = Number(value.over * before[i].under - before[i].over * value.under) / Number(value.under * before[i].under) / (Number(widthOf(next).over) / Number(widthOf(next).under));
      assert.ok(Math.abs(apart) <= 0.5000001, 'what lies under the pointer stays there');
    });
    const { scale } = placeIn(frame, next);
    assert.ok(factor > 1 ? scale > 1 : scale < 1, 'it goes the way that was asked');
    assert.ok(Math.abs(scale / factor - 1) < 0.02 || Math.abs(factor - 1) < 0.1);
    assert.deepEqual(placeIn(frame, moved(frame, 5, 7)), { scale: 1, x: 5, y: 7 });
  });
  assert.equal(pixelNear(over(one, raised(fraction(10n), 5000))).power, -800);
});

test('a machine that is lost in a window is not asked', () => {
  const lost = (text: string, depth: number, x = one): Machine[] => machinesFor(taped(text), window(64, 64, raised(fraction(10n), -depth), x, x));
  assert.equal(lost('y = x^2', 2).length, 3);
  assert.equal(lost('y = x^2', 40).length, 2, 'floats have no digits left there');
  assert.ok(lost('sin(x) − x = sin(y) − y', 9, zero).length < 3, 'too much cancels out');
});
