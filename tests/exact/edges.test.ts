/**
 * Where numbers stop being ordinary: too large for a machine, too small for it, and nought over nought. Both machines have to say the
 * same there, and nothing that is not so.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fraction, over, type Fraction } from '../../src/exact/numbers/fraction.ts';
import { accountOf } from '../../src/exact/plot/account.ts';
import { createChecker } from '../../src/exact/plot/check.ts';
import { createFloats } from '../../src/exact/plot/floats.ts';
import { frameAround } from '../../src/exact/plot/frames.ts';
import { PARTS, type Frame } from '../../src/exact/plot/machine.ts';
import { machinesFor, picture } from '../../src/exact/plot/picture.ts';
import { ALL, OPEN, PART } from '../../src/exact/plot/settle.ts';
import { taped } from '../../src/exact/plot/tape.ts';
import { createWholes } from '../../src/exact/plot/wholes.ts';
import { finish } from '../support/finish.ts';

const zero = fraction(0n);
/** A window around the origin that is so many units high. */
const window = (span: Fraction, width = 96, height = 80): Frame => frameAround(zero, zero, over(span, fraction(BigInt(height))), width, height);

/** How many pixels came to each verdict, and how many proofs the second look refused. */
function settled(text: string, frame: Frame) {
  const tape = taped(text);
  const accepts = createChecker(createWholes(tape, frame, 200));
  const counts = [0, 0, 0, 0];
  let refused = 0;
  for (const block of picture(frame, machinesFor(tape, frame))) {
    if (!block) continue;
    counts[block.verdict] += (Math.min(frame.width, block.x + block.size) - block.x) * (Math.min(frame.height, block.y + block.size) - block.y);
    if (block.verdict !== OPEN && !accepts(block)) refused += 1;
  }
  return { counts, refused };
}

test('a power of a power of a power is as high as it is written', () => {
  // Counted in 32 bits the exponent would be nought, and everything would be one.
  const { counts, refused } = settled('(((x^256)^256)^256)^256 = 1', window(fraction(6n), 24, 20));
  assert.equal(refused, 0);
  assert.equal(counts[ALL], 0);
  assert.ok(counts[PART] >= 40 && counts[PART] <= 80, String(counts));
  const steep = settled('(((x^1000)^1000)^1000)^1000 = y', window(fraction(6n), 24, 20));
  assert.deepEqual([steep.refused, steep.counts[OPEN], steep.counts[ALL]], [0, 0, 0]);
});

test('what is too small for a machine is not nought for it', () => {
  const wide = window(fraction(20000n));
  for (const text of ['y = e^x', 'y = exp(−x^2)', 'y = 1/(1 + exp(−x))', 'y = 2^x', 'y = x^100']) {
    const { counts, refused } = settled(text, wide);
    assert.deepEqual([refused, counts[OPEN]], [0, 0], text);
  }
  assert.deepEqual(settled('e^x > 0', wide).counts, [0, 0, 96 * 80, 0]);
  assert.deepEqual(settled('exp(−x^2) − exp(−1/x^2) = 0 and exp(x) ≤ 0', wide).counts, [96 * 80, 0, 0, 0]);
});

test('beside a point where it is nought over nought, a quotient stays close to what it comes to', () => {
  // The number that each comes to where x is nought, or at the point behind it.
  const comes: [text: string, to: number, at?: number][] = [
    ['sin(x)/x', 1], ['(1 − cos(x))/x^2', 0.5], ['(x − sin(x))/x^3', 1 / 6], ['(exp(x) − 1)/x', 1], ['tan(3x)/x', 3], ['atan(x)/sin(2x)', 0.5], ['(exp(x) − exp(−x))/ln(1 + x)', 2],
    ['(x^2 − 1)/(x − 1)', 2, 1], ['ln(x)/(x − 1)', 1, 1], ['sin(2x + 4)/(x + 2)', 2, -2], ['(cbrt(x) − 1)/(x − 1)', 1 / 3, 1],
  ];
  const frame: Frame = { digits: 1, power: -6, column: -200n, row: 100n, width: 400, height: 200 };
  for (const [text, to, at = 0] of comes) {
    const tape = taped(`${text} < 0`);
    assert.ok(tape.limits.size > 0, text);
    const middle = (at + 200 / 64) * 64 * PARTS;
    for (const machine of [createFloats(tape, frame), createWholes(tape, frame)]) {
      for (const [left, right] of [[middle - 256, middle], [middle, middle + 256], [middle - 256, middle + 256]]) {
        machine.look(left, 0, right, 1);
        const [low, high] = machine.spell(0).map((end) => Number(end.replace('−', '-').replace(/ × 10.*/, 'e-9')));
        assert.ok(low <= to && high >= to && high - low < 0.02, `${text}: ${low} to ${high}`);
      }
    }
  }
});

test('a quotient of what has no slope there, or that does not come to nought over nought, is given no such ends', () => {
  assert.equal(taped('sqrt(x)/x = y').limits.size, 0);
  assert.equal(taped('sin(x)/y = 1').limits.size, 0);
  assert.ok(taped('sin(x)/(x^2 − x) = y').limits.size > 0);
  assert.equal(taped('(x + 1)/x = y').limits.size, 0);
  assert.equal(taped('ln(x + 1)/sqrt(x) = y').limits.size, 0);
  // Close to x = 0 both parts come back to nought again and again.
  const { refused, counts } = settled('(x^2 sin(1/x))/(x sin(1/x)) = y', window(fraction(2n), 24, 20));
  assert.deepEqual([refused, counts[ALL]], [0, 0]);
});

test('the curves of the school book that have a gap are settled, but for a few pixels at the gap', () => {
  for (const text of ['y = sin(x)/x', 'y = (1 − cos(x))/x^2', 'y = (x^2 − 1)/(x − 1)', 'y = (x − 1)/(x^2 − 1)', 'y = (e^x − 1)/x']) {
    const { counts, refused } = settled(text, window(fraction(9n)));
    assert.equal(refused, 0, text);
    assert.ok(counts[OPEN] <= 4 && counts[PART] > 70, `${text}: ${counts}`);
  }
});

test('from far away a line beside its poles is found in every pixel that it passes', () => {
  // Each pixel is several units wide, so there are poles in all of them, and between any two the line takes every value.
  for (const text of ['y = tan(x)', 'y = 1/sin(x)', 'tan(x y) = 1']) {
    const { counts, refused } = settled(text, window(fraction(400n), 48, 40));
    assert.deepEqual([counts, refused], [[0, 48 * 40, 0, 0], 0], text);
  }
  // Half as far away some pixels lie between the line and its pole.
  const { counts, refused } = settled('y = tan(x)', window(fraction(30n), 48, 40));
  assert.deepEqual([counts[ALL], counts[OPEN], refused], [0, 0, 0]);
});

test('at zero and at one a function that is exact there is so for both machines', () => {
  for (const text of ['atan(x) > 0', 'y ≥ atan(x)', 'atan(y/x) ≤ 0', 'ln(x) ≥ 0', 'e^x ≤ 1', 'sin(x) > 0 and x < 1', 'asin(x) ≤ y']) {
    const { counts, refused } = settled(text, window(fraction(6n)));
    assert.deepEqual([counts[OPEN], refused], [0, 0], text);
  }
});

test('where a point is found and no edge, nothing is said of an edge', () => {
  const frame = window(fraction(9n), 24, 20);
  const { counts } = settled('(x + y)/2 ≥ sqrt(x y)', frame);
  assert.ok(counts[ALL] > 50 && counts[PART] > 0);
  const [at, below] = [frame.width / 2 + 5, frame.height / 2 - 6];
  const { answer, words } = finish(accountOf(taped('(x + y)/2 ≥ sqrt(x y)'), frame, at, below));
  assert.equal(answer, 'There is a point.');
  assert.match(words, /could not be settled|holds exactly/);
});
