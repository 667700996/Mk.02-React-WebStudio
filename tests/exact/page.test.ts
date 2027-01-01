/**
 * What lies between the proof and the reader: the lines of the grid, the link to a place, the words, and the work as it is shared among
 * threads. Several shares have to make the picture that one would have drawn.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { placeOf, printPlot, readPlot } from '../../src/exact/address.ts';
import { EXAMPLES } from '../../src/exact/examples.ts';
import { compare, fraction, fractionOf, minus, over, raised, readDecimal, readSuperscript, times, type Fraction } from '../../src/exact/numbers/fraction.ts';
import { accountOf, INSIDE, roughly } from '../../src/exact/plot/account.ts';
import { ticksOf } from '../../src/exact/plot/axes.ts';
import { frameAround, pointAt, widthOf } from '../../src/exact/plot/frames.ts';
import type { Frame } from '../../src/exact/plot/machine.ts';
import { ALL, NOTHING, OPEN, PART } from '../../src/exact/plot/settle.ts';
import { taped } from '../../src/exact/plot/tape.ts';
import { answerTo, begin, isDrawn, learn, settledIn, type Progress } from '../../src/exact/progress.ts';
import { createSession, type News } from '../../src/exact/session.ts';
import { forAll, gen } from '../support/property.ts';
import { finish } from '../support/finish.ts';

const eighth = fraction(1n, 8n);
const around = (x: Fraction, y: Fraction, wanted: Fraction, width = 96, height = 80): Frame => frameAround(x, y, wanted, width, height);
const [zero, one] = [fraction(0n), fraction(1n)];

/** Lets some threads draw one picture, each a little at a time, and gathers what they tell. */
function drawn(text: string, frame: Frame, threads: number, then?: (news: News) => void) {
  const { width, height } = frame;
  const verdicts = new Uint8Array(width * height).fill(255);
  const usual = new Uint8Array(width * height);
  let progress: Progress = begin(1, frame, threads);
  let clock = 0;
  const hear = (news: News) => {
    then?.(news);
    if (news.kind === 'usual') return usual.set(news.drawn, news.row * width);
    if (news.kind === 'blocks') {
      const counts = [...progress.counts] as [number, number, number, number];
      const { blocks }: { blocks: Int32Array } = news;
      for (let i = 0; i < blocks.length; i += 4) {
        const [left, top, size, verdict] = blocks.slice(i, i + 4);
        for (let v = top; v < Math.min(height, top + size); v++) {
          for (let u = left; u < Math.min(width, left + size); u++) {
            assert.equal(verdicts[v * width + u], 255, 'no pixel is settled twice');
            verdicts[v * width + u] = verdict;
            counts[verdict] += 1;
          }
        }
      }
      progress = learn(progress, { kind: 'sized', turn: 1, counts });
    }
    progress = learn(progress, news);
  };
  // A clock that only goes on when somebody looks at it, so that every slice is as long as the one before.
  const sessions = Array.from({ length: threads }, () => createSession(hear, () => (clock += 1)));
  sessions.forEach((session, index) => session.take({ kind: 'draw', turn: 1, text, frame, share: { index, of: threads } }));
  while (sessions.map((session) => session.work(40)).some(Boolean));
  sessions[0].take({ kind: 'compare', turn: 1, verdicts, usual });
  return { verdicts, usual, progress: () => progress, sessions };
}

test('whoever shares the work comes to the same picture', () => {
  for (const { text, view } of [EXAMPLES[1], EXAMPLES[3], EXAMPLES[8]]) {
    const frame = around(view.x, view.y, over(view.span, fraction(80n)));
    const alone = drawn(text, frame, 1);
    const together = drawn(text, frame, 5);
    assert.deepEqual(together.verdicts, alone.verdicts, text);
    assert.deepEqual(together.usual, alone.usual, text);
    const [first, last] = [alone.progress(), together.progress()];
    assert.ok(isDrawn(last) && settledIn(last) === 96 * 80 && last.checked === last.proofs && last.refused === 0, text);
    assert.deepEqual([first.counts, first.proofs, first.compared], [last.counts, last.proofs, last.compared], text);
    assert.equal(answerTo(last).answer, 'Every pixel is proven.');
  }
});

test('an answer to an old question changes nothing', () => {
  const told: News[] = [];
  const session = createSession((news) => told.push(news), () => 0);
  const frame = around(zero, zero, eighth);
  session.take({ kind: 'draw', turn: 7, text: 'y = x', frame, share: { index: 0, of: 1 } });
  session.take({ kind: 'ask', turn: 6, x: 1, y: 1 });
  assert.equal(told.length, 0);
  session.take({ kind: 'ask', turn: 7, x: 1, y: 1 });
  session.work(1);
  assert.equal(told[0].kind, 'account');
  const before = begin(8, frame, 1);
  assert.equal(learn(before, told[0]), before);
  assert.equal(answerTo(begin(0, { ...frame, width: 0, height: 0 }, 0)).answer, 'No picture yet.');
  assert.equal(answerTo({ ...before, refused: 1 }).answer, 'Not to be trusted.');
  assert.equal(answerTo(learn(before, { kind: 'failed' })).answer, 'It broke off.');
});

test('a proof that takes long gives way to the next picture', () => {
  const told: News[] = [];
  let looks = 0;
  // The clock goes on by one each time that somebody looks at it, so every piece of work is a few steps long.
  const session = createSession((news) => told.push(news), () => looks++);
  const frame = around(zero, zero, eighth);
  session.take({ kind: 'draw', turn: 1, text: 'y = x^x', frame, share: { index: 0, of: 1 } });
  session.take({ kind: 'ask', turn: 1, x: 48, y: 32 });
  for (let i = 0; i < 20; i++) session.work(4);
  // What is said of the pixel comes first, and its small ones are still being asked for.
  assert.equal(told.length, 1);
  assert.ok(told[0].kind === 'account' && told[0].account.inside === null && told[0].account.words.length > 0);
  session.take({ kind: 'draw', turn: 2, text: 'y = x', frame, share: { index: 0, of: 1 } });
  while (session.work(64));
  assert.ok(told.some(({ kind }) => kind === 'drawn'));
  assert.ok(told.slice(1).every(({ kind, turn }) => turn === 2 && kind !== 'account'));
});

test('what no machine can settle is left open at once, and said to be open', () => {
  // The same everywhere where x is above zero, and by no rule that is known here.
  const frame = around(fraction(5n), zero, eighth);
  const { progress, verdicts } = drawn('atan(x) + atan(1/x) = π/2', frame, 2);
  assert.equal(progress().counts[OPEN], 96 * 80);
  assert.ok(verdicts.every((verdict) => verdict === OPEN));
  assert.equal(answerTo(progress()).answer, 'Nothing is settled.');
  assert.equal(answerTo({ ...progress(), counts: [96 * 80 - 1, 0, 0, 1] }).answer, 'All but 1 pixel.');
  assert.equal(answerTo({ ...progress(), counts: [3600, 0, 0, 4080] }).answer, 'Only 46% is settled.');
  assert.equal(answerTo({ ...progress(), counts: [7, 0, 0, 7673] }).answer, 'Only a few pixels are settled.');
  assert.match(answerTo({ ...progress(), counts: [96 * 80 - 1, 0, 0, 1] }).words, /^In 7,679 pixels there is nothing\. One could not be settled in this way/);
});

test('the lines of the grid stand at round numbers, at any depth', () => {
  forAll(gen.record({ x: gen.int(-9999, 9999), power: gen.int(-120, 12), apart: gen.int(60, 200) }), ({ x, power, apart }) => {
    const frame = around(fraction(BigInt(x), 7n), fraction(BigInt(-x), 3n), raised(fraction(10n), power), 1000, 700);
    for (const along of ['x', 'y'] as const) {
      const ticks = ticksOf(frame, along, apart);
      const length = along === 'x' ? 1000 : 700;
      // Steps of one, two and five are never more than two and a half times as far apart as they have to be.
      assert.ok(ticks.length >= Math.floor(length / (2.6 * apart)) && ticks.length <= length / apart + 1, `${ticks.length} lines`);
      assert.ok(ticks.every(({ at }) => at >= 0 && at <= length));
      const values = ticks.map(({ at }) => pointAt(frame, along === 'x' ? at : 0, along === 'y' ? at : 0)[along === 'x' ? 0 : 1]);
      for (let i = 1; i < ticks.length; i++) assert.ok(Math.abs(ticks[i].at - ticks[i - 1].at) >= apart - 0.01);
      ticks.forEach(({ label, isZero }, i) => {
        assert.equal(isZero, label === '0');
        if (label.includes('…')) return;
        const [number, tens] = label.replace('−', '').split('·10');
        const size = times(readDecimal(number), raised(fraction(10n), tens ? Number([...tens].map(readSuperscript).join('')) : 0));
        const said = label.startsWith('−') ? minus(zero, size) : size;
        const off = minus(said, values[i]);
        // A place is told to a thousandth of a pixel.
        assert.ok(compare(times(off, off), raised(times(widthOf(frame), fraction(1n, 500n)), 2)) < 0, `${label} at ${ticks[i].at}`);
      });
    }
  });
});

test('a link leads back to the same window, to the last digit', () => {
  forAll(gen.record({ x: gen.int(-1e6, 1e6), depth: gen.int(-200, 3), ratio: gen.pick([1, 2, 1.5]), text: gen.pick(EXAMPLES.map(({ text }) => text)) }), ({ x, depth, ratio, text }) => {
    const frame = around(fraction(BigInt(x), 13n), fraction(BigInt(x), 9n), raised(fraction(10n), depth), 300, 200);
    const read = readPlot(printPlot(text, frame, ratio));
    assert.ok(read?.place);
    assert.equal(read.text, text);
    const own = placeOf(frame, ratio);
    for (const part of ['x', 'y', 'pixel'] as const) assert.equal(compare(read.place[part], own[part]), 0, part);
    const { x: middleX, y: middleY, pixel } = read.place;
    assert.deepEqual(around(middleX, middleY, over(pixel, fractionOf(ratio)), 300, 200), frame);
  });
  assert.deepEqual(readPlot(printPlot('y = x', null, 2)), { text: 'y = x', place: null });
  assert.equal(readPlot('%E2%88'), null);
  assert.equal(readPlot('x'.repeat(2000)), null);
  assert.equal(readPlot('y~0_1_2_3'), null);
});

test('the account of a pixel says what is known of it, and why', () => {
  const frame = around(zero, zero, eighth, 64, 64);
  const said = (text: string, x: number, y: number) => finish(accountOf(taped(text), frame, x, y));
  const line = said('y = x/2 + 0.02', 40, 27);
  assert.deepEqual([line.verdict, line.answer], [PART, 'The line passes here.']);
  assert.deepEqual(line.points.map(({ sign }) => sign).sort(), ['+', '−']);
  // The line falls by half a pixel on its way through, so of the small ones inside it takes one to two in each column.
  const inside = line.inside!;
  const crossed = inside.filter((verdict) => verdict === PART).length;
  assert.ok(crossed >= INSIDE && crossed <= 2 * INSIDE && !inside.includes(OPEN));
  assert.match(said('x > y', 60, 60).words, /^Everywhere in this pixel x − y is above zero\. So it holds at every point\.$/);
  assert.equal(said('x > y', 60, 60).verdict, ALL);
  assert.match(said('x^2 + y^2 = 0', 32, 32).words, /x = 0 and y = 0, it holds exactly/);
  assert.match(said('exp(x) = 0', 5, 5).words, /No power of a number above zero is ever zero/);
  assert.match(said('sin(x)^2 + cos(x)^2 = 1', 5, 5).words, /both sides are the same by the rules of algebra\. So it holds/);
  assert.match(said('(x + 1)^2 = x^2 + 2x', 5, 5).words, /the left side is 1 more than the right one/);
  assert.match(said('y/x = y/x + 0.5', 5, 5).words, /the left side is 0\.5 less than the right one/);
  assert.match(said('sqrt(x − 9) = y', 5, 5).words, /has no value\. So no point/);
  assert.equal(said('x < 0.05', 32, 5).answer, 'The edge passes here.');
  assert.equal(said('y = 1', 5, 5).verdict, NOTHING);
});

test('a length is told with two digits that count', () => {
  const cases: [Fraction, string][] = [[one, '1.0'], [fraction(1n, 3n), '0.33'], [fraction(123456n), '123456'], [fraction(1n, 700n), '0.0014'], [fraction(1n, 70000n), '1.4 × 10⁻⁵'], [raised(fraction(10n), 9), '1.0 × 10⁹'],
    [fraction(998n, 10n ** 23n), '1.0 × 10⁻²⁰'], [fraction(9999999n), '1.0 × 10⁷']];
  for (const [value, text] of cases) assert.equal(roughly(value), text);
});
