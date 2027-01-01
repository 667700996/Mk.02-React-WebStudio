/**
 * Two ways to the same points: algebra finds them in the whole plane, and the picture proves pixels without knowing of it. They have to
 * agree. A crossing in a pixel is proven by a walk around it, and that walk is tested by itself.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { digits, numbersIn } from '../../src/exact/curve/roots.ts';
import { brief, findingOf, inOrder, isWhole, nameOf, placeIn, polyText, roomFor, saysOf, shown, spelt, type Finding, type Spot } from '../../src/exact/curve/tell.ts';
import { EXAMPLES } from '../../src/exact/examples.ts';
import { ABOVE, AT, BELOW } from '../../src/exact/formula/parse.ts';
import { compare, fraction, over, readDecimal, ZERO } from '../../src/exact/numbers/fraction.ts';
import { accountOf } from '../../src/exact/plot/account.ts';
import { turnsOn, wayAround } from '../../src/exact/plot/around.ts';
import { createChecker } from '../../src/exact/plot/check.ts';
import { frameAround } from '../../src/exact/plot/frames.ts';
import { PARTS } from '../../src/exact/plot/machine.ts';
import { machinesFor, picture } from '../../src/exact/plot/picture.ts';
import { ALL, OPEN, PART, type Block, type Box } from '../../src/exact/plot/settle.ts';
import { taped } from '../../src/exact/plot/tape.ts';
import { createWholes } from '../../src/exact/plot/wholes.ts';
import { forAll, gen } from '../support/property.ts';
import { finish } from '../support/finish.ts';

const spotsOf = (finding: Finding): Spot[] => ('spots' in finding ? inOrder(finding.spots) : []);
/** All pixels of a window with what is known of them, and how many proofs a second look refuses. */
function seen(text: string, span: string, size = 90) {
  const frame = frameAround(ZERO, ZERO, over(readDecimal(span), fraction(BigInt(size))), size, size);
  const tape = taped(text);
  const check = createChecker(createWholes(tape, frame, 200));
  const verdicts = new Uint8Array(size * size);
  const around: Block[] = [];
  let refused = 0;
  for (const block of picture(frame, machinesFor(tape, frame))) {
    if (!block) continue;
    if (block.verdict !== OPEN && !check(block)) refused++;
    if (block.evidence.kind === 'around') around.push(block);
    for (let y = block.y; y < Math.min(size, block.y + block.size); y++) verdicts.fill(block.verdict, y * size + block.x, y * size + Math.min(size, block.x + block.size));
  }
  return { frame, tape, verdicts, around, refused, size };
}

test('every point that algebra finds lies in a pixel in which there is one', () => {
  for (const [text, span] of [['y^2 = x^3 − x', '5'], ['(x^2 + y^2)^3 = 4x^2 y^2', '2.3'], ['(x^2 + y^2 − 1)^3 = x^2 y^3', '3.1'], ['(x^2 + 4y^2 − 4)(4x^2 + y^2 − 4) = −1/2', '5'], ['x^3 = x + y/10 and y^3 = y + x/10', '2.9'], ['x^2 + y^2 = 2 and y = x^2 − x/3', '4'], ['x^3 + y^3 = 3x y + 1/7', '7']]) {
    const { frame, verdicts, refused, size } = seen(text, span);
    const spots = spotsOf(findingOf(text));
    assert.ok(spots.length > 1 && refused === 0, text);
    for (const spot of spots) {
      const place = placeIn(frame, spot);
      if (!place) continue;
      const verdict = verdicts[Math.floor(place[1]) * size + Math.floor(place[0])];
      assert.ok(verdict === PART || verdict === ALL, `${text} at ${digits(spot.x, 4)}, ${digits(spot.y, 4)}: ${verdict}`);
    }
  }
});

test('where two curves cross, as many pixels are filled as algebra has points', () => {
  // None of these lies on the edge of a pixel, so each has one for itself.
  for (const [text, span] of [['x^3 = x + y/10 + 1/77 and y^3 = y + x/10 + 1/91', '2.9'], ['x^2 + y^2 = 2 and y = x^2 − x/3', '4.1'], ['(x − 1/9)^2 + y^2 = 1 and x y = 1/5', '3.3'], ['x + y = 1/7 and x − y = 2/7', '3.1']]) {
    const { verdicts, around, refused } = seen(text, span);
    const count = spotsOf(findingOf(text)).length;
    assert.deepEqual([verdicts.filter((one) => one === PART).length, verdicts.filter((one) => one === OPEN).length, refused], [count, 0, 0], text);
    assert.equal(around.length, count, text);
  }
  // Without powers algebra has nothing to say, and the walk still finds them. The point of x = 1 lies on an edge.
  assert.equal(findingOf('y = sin(3x) and x = cos(2y)').kind, 'none');
  assert.equal(seen('y = sin(3x) and x = cos(2y)', '4.1').around.length, 1);
  // Here a pixel is an eighth wide.
  const edge = seen('x = 1 and y^2 = 2', '11.25');
  assert.deepEqual([edge.verdicts.filter((one) => one === PART).length, edge.verdicts.filter((one) => one === OPEN).length, edge.refused], [4, 0, 0]);
});

test('a walk that does not go round proves nothing, and the second look sees it', () => {
  const { frame, tape, around } = seen('x + y = 1/7 and x − y = 2/7', '3.1');
  const check = createChecker(createWholes(tape, frame, 200));
  const [block] = around;
  assert.ok(block.evidence.kind === 'around' && check(block));
  const [left, top, right, bottom] = block.evidence.box;
  const width = right - left;
  const beside: Box = left - width - 2 >= block.x * PARTS ? [left - width - 2, top, left - 2, bottom] : [right + 2, top, right + width + 2, bottom];
  assert.equal(check({ ...block, evidence: { kind: 'around', box: beside } }), false);
  assert.equal(check({ ...block, x: block.x + 1 }), false);
  assert.equal(check({ ...block, verdict: ALL }), false);
  const { answer, words, bounds, boxes } = finish(accountOf(tape, frame, block.x, block.y));
  assert.equal(answer, 'They meet here.');
  assert.ok(words.includes('never zero together') && bounds.length === 4 && boxes.length === 1);
  assert.ok(bounds.every(({ low, high }) => low.startsWith('−') === high.startsWith('−')));
});

test('the turns on a walk are those of the direction, for any two straight or bent sides', () => {
  const box: Box = [0, 0, 1200, 1200];
  forAll(gen.record({ x: gen.int(-600, 1800), y: gen.int(-600, 1800), power: gen.int(1, 3), turn: gen.float(0, 6.28), isTurned: gen.pick([false, true]) }), ({ x, y, power, turn, isTurned }) => {
    // Signs are only sampled here, and right beside the way a change of sign would fall between two samples.
    if ([x, y, x - 1200, y - 1200].some((distance) => Math.abs(distance) < 25)) return;
    // The direction of (z − a)ⁿ goes round n times, and the other way when it is seen in a mirror.
    const at = (u: number, v: number): [number, number] => {
      const [size, angle] = [Math.hypot(u - x, v - y) ** power, power * Math.atan2(v - y, u - x) + turn];
      return [size * Math.cos(angle), (isTurned ? -1 : 1) * size * Math.sin(angle)];
    };
    const signs = wayAround(box).map(([left, top, right, bottom]) => {
      const seen = [0, 0];
      for (let i = 0; i <= 40; i++) at(left + ((right - left) * i) / 40, top + ((bottom - top) * i) / 40).forEach((value, part) => (seen[part] |= value < 0 ? BELOW : value > 0 ? ABOVE : AT));
      return [seen[0], seen[1]] as const;
    });
    const turns = turnsOn(signs);
    if (!turns) return;
    assert.ok(x > 0 && x < 1200 && y > 0 && y < 1200);
    assert.equal(turns, isTurned ? -power : power);
  }, { runs: 400 });
  const side = (from: number, to: number) => (to < 650 ? BELOW : from > 650 ? ABOVE : BELOW | AT | ABOVE);
  assert.equal(turnsOn(wayAround(box).map(([left, top, right, bottom]) => [side(left, right), side(top, bottom)] as const)), 1);
  // With one sign unknown on a single stretch there is no telling.
  assert.equal(turnsOn(wayAround(box).map(([left, top, right, bottom], i) => [i ? side(left, right) : AT, i ? side(top, bottom) : AT] as const)), 0);
});

test('what is said fits what was found', () => {
  const said = (text: string) => saysOf(findingOf(text)).answer;
  const words = (text: string) => saysOf(findingOf(text)).words;
  assert.equal(said('y^2 = x^3 − x'), 'The curve has 2 pieces, 1 of them closed.');
  assert.equal(said('y^2 = x^3 − x^2'), 'The curve has 2 pieces, 1 of them a single point.');
  assert.equal(said('(x^2 + 4y^2 − 4)(4x^2 + y^2 − 4) = −1/2'), 'The curve has 4 pieces, all of them closed.');
  assert.equal(said('x^2 + y^2 < 4'), 'The edge is one piece, and it is closed.');
  assert.equal(said('x^2 + y^2 = 0'), 'The curve is a single point.');
  assert.equal(said('x^2 + y^2 = −1'), 'The curve has no point.');
  assert.equal(said('x = 1 and y = 1'), 'They meet at 1 point, and nowhere else.');
  assert.equal(said('x y = 1 and x^2 y = x'), 'They share a whole curve.');
  assert.equal(said('y = x and y = x + 1'), 'They never meet.');
  // Which of these are there, and in which order, is told by the two ways of looking at each point.
  assert.equal(words('x^2 + y^2 = 0'), 'It cuts nothing off. There is nothing else, however far one goes.');
  assert.equal(words('x^3 = y^5'), 'It cuts the plane into 2 parts. It never meets itself and never turns back, however far one goes. At 1 point both slopes are zero, and still it runs on without a corner.');
  assert.equal(words('y^2 = x^3'), 'It cuts the plane into 2 parts. It never meets itself, ends in a tip at 1 point and turns nowhere else, however far one goes.');
  // x + y = t³ and x − y = t², so x turns at t = −2/3 and y at t = 2/3.
  assert.equal(words('(x + y)^2 = (x − y)^3'), 'It cuts the plane into 2 parts. It never meets itself, ends in a tip at 1 point and turns at 2 other points, however far one goes.');
  assert.equal(words('(x^2 + y^2)^2 = x^2 − y^2'), 'It cuts the plane into 3 parts. It meets itself at 1 point and turns at 6 other points, however far one goes.');
  const names = (text: string) => spotsOf(findingOf(text)).map(nameOf);
  // Two more branches turn where they touch the axis, and nothing is said against that.
  assert.equal(words('y(y − x^2) = 0'), 'It cuts the plane into 4 parts. It meets itself at 1 point and turns nowhere else, however far one goes.');
  assert.deepEqual([names('x^3 = y^4'), names('x^3 = −y^4')], [['It turns at the left'], ['It turns at the right']]);
  assert.deepEqual([names('y^3 = x^4'), names('y^3 = −x^4'), names('x^3 = y^5')], [['It turns at the bottom'], ['It turns at the top'], ['Both slopes are zero']]);
  assert.deepEqual(names('(x + y)^2 = (x − y)^3'), ['It ends in a tip', 'It turns at the right', 'It turns at the bottom']);
  assert.deepEqual(['(x − y)^2 >= 0', '(x − y)^2 < 0', 'x^2 + y^2 > −1'].map(said), ['It is true everywhere.', 'It is true nowhere.', 'It is true everywhere.']);
});

test('the formulas to begin with are what their words say', () => {
  const settled = EXAMPLES.map(({ name, text }) => [name, findingOf(text)] as const).filter(([, { kind }]) => kind !== 'none');
  assert.deepEqual(settled.map(([name]) => name), ['Thin as a hair', 'Four ovals', 'Nine points', 'One point']);
  const facts = Object.fromEntries(settled.map(([name, finding]) => [name, finding.kind === 'shape' ? finding.facts : finding.kind === 'meeting' ? [finding.spots.length, finding.most] : null]));
  assert.deepEqual(facts, {
    'Thin as a hair': { pieces: 2, closed: 2, lone: 0, parts: 3 },
    'Four ovals': { pieces: 4, closed: 4, lone: 0, parts: 5 },
    'Nine points': [9, 9],
    'One point': { pieces: 1, closed: 0, lone: 1, parts: 1 },
  });
  const [, ovals] = settled[1];
  assert.ok(ovals.kind === 'shape' && ovals.spots.every(({ kind }) => ['left', 'right', 'lowest', 'highest'].includes(kind)));
  const window = frameAround(ZERO, ZERO, over(readDecimal('4.6'), fraction(620n)), 1328, 620);
  assert.ok(ovals.spots.every((spot) => placeIn(window, spot)));
  assert.equal(placeIn(frameAround(fraction(9n), ZERO, fraction(1n, 620n), 1328, 620), ovals.spots[0]), null);
});

test('a tip is a tip and a bend is a bend, however they lie', () => {
  forAll(gen.record({ a: gen.int(-3, 3), b: gen.int(-3, 3), c: gen.int(-3, 3), d: gen.int(-3, 3), x: gen.int(-2, 2), y: gen.int(-2, 2), power: gen.pick([[2, 3], [3, 4], [2, 5], [3, 5], [4, 5]] as const) }), ({ a, b, c, d, x, y, power: [m, n] }) => {
    if (a * d === b * c) return;
    const at = `(x − ${x}) + ${b}(y − ${y})`.replaceAll('− -', '+ ').replaceAll('+ -', '− ');
    const first = `(${a}${at})^${m}`;
    const second = `(${c}(x − ${x}) + ${d}(y − ${y}))^${n}`.replaceAll('− -', '+ ').replaceAll('+ -', '− ');
    const finding = findingOf(`${first} = ${second}`);
    assert.ok('spots' in finding);
    // u^m = v^n runs through its middle with one direction if m is odd, and comes back out of it if m is even.
    const middle = finding.spots.filter(({ x: across, y: down }) => across.exact && down.exact && !compare(across.exact, fraction(BigInt(x))) && !compare(down.exact, fraction(BigInt(y))));
    assert.deepEqual([middle.length, middle[0]?.kind === 'tip'], [1, m % 2 === 0], `${first} = ${second}`);
  }, { runs: 80 });
  // At all four points (±√2, ±√3), and none of the two numbers can be written down.
  const kinds = (text: string) => spotsOf(findingOf(text)).filter(({ x, y }) => /^−?1\.414/.test(digits(x, 3)) && /^−?1\.732/.test(digits(y, 3))).map(({ kind }) => kind);
  assert.deepEqual(kinds('(y^2 − 3)^2 = (x^2 − 2)^3'), ['tip', 'tip', 'tip', 'tip']);
  assert.deepEqual(kinds('(x^2 − 2)^2 = (y^2 − 3)^5'), ['tip', 'tip', 'tip', 'tip']);
  assert.deepEqual(kinds('(y^2 − 3)^3 = (x^2 − 2)^4'), ['highest', 'lowest', 'highest', 'lowest']);
  assert.deepEqual(kinds('(x^2 − 2)^3 = (y^2 − 3)^4'), ['right', 'right', 'left', 'left']);
  // An edge keeps its tip, whatever else runs through it unseen, and also where the sign is the same on both sides.
  for (const [text, tip] of [['y^2 > x^3', true], ['(y^2 − x^3)(x − y)^2 >= 0', true], ['(y^2 − x^3)^2 > 0', true], ['(y^3 − x^4)^2 > 0', false], ['y^3 > x^4', false]] as const) {
    const at = spotsOf(findingOf(text)).find(({ x, y }) => x.exact?.over === 0n && y.exact?.over === 0n);
    assert.equal(at?.kind, tip ? 'tip' : 'lowest', text);
  }
});

test('where nothing can be said the true reason is given', () => {
  const why = (text: string) => { const finding = findingOf(text); return finding.kind === 'none' ? finding.why : finding.kind; };
  for (const text of ['y = sin(x)', 'sin(x)/x = y', 'sqrt(x) = y', 'x^20 = sin(y)', 'x^−2 = |y|', 'y = x/0']) assert.equal(why(text), 'other', text);
  for (const text of ['y = x^17', 'x^9 y^9 = 1', '(x^5 + y)^4 = 2', '(x^9 = y or y^9 = x) and x = 1']) assert.equal(why(text), 'high', text);
  for (const text of ['x^−17 = y', '1/(x^9 y^9) = 1', 'y < 1/x^9']) assert.equal(why(text), 'high', text);
  for (const text of ['x > 1 and y = 2', 'x = 1 and y = 2 and x = y', 'x > 1 or y = 2', '(x = 1 and y = 1) or x = 2']) assert.equal(why(text), 'joined', text);
  for (const text of ['1 = 2', 'x = 1 and 1 = 2', 'x = 1 or 2 = 2']) assert.equal(why(text), 'flat', text);
  // What is true or false without a letter only decides whether the rest counts.
  assert.deepEqual(findingOf('x = 0 or 1 = 2'), findingOf('x = 0'));
  assert.deepEqual(findingOf('x = x and y > 1'), findingOf('y > 1'));
  assert.deepEqual(findingOf('(x = 1 and 1 = 1) or (y = 2 and 1 = 2)'), findingOf('x = 1'));
  assert.equal(findingOf('(x = 1 and y = 1) or 1 = 2').kind, 'meeting');
  for (const text of ['y = sin(x)', 'y = x^17', 'x > 1 or y = 2', '1 = 2']) assert.deepEqual([saysOf(findingOf(text)).answer, saysOf(findingOf(text)).words.endsWith('.')], ['', true]);
  // Ten lines, and all twenty-five crossings of five with five. Around a prime there are as many factors, and no number is large.
  const lines = '(y − x − 1)(y − 2x − 3)(y + 3x − 4)(y − 4x + 5)(y + 5x + 7) = 0 and (y + x + 2)(y + 2x − 9)(y − 3x − 8)(y + 4x + 3)(y − 5x − 1) = 0';
  assert.equal(spotsOf(findingOf(lines)).length, 25);
});

test('a number in a table is short, says when more follows, and never looks like another', () => {
  const briefs = (...numbers: (number | bigint)[]) => numbersIn(numbers.map(BigInt)).map(brief);
  assert.deepEqual(briefs(-1, 3), ['1/3']);
  assert.deepEqual(briefs(-9101, 12345), ['0.737221…']);
  assert.deepEqual(briefs(-2, 0, 1), ['−1.414213…', '1.414213…']);
  assert.deepEqual(briefs(-1, 0, 2n * 10n ** 30n), ['−7.071…·10⁻¹⁶', '7.071…·10⁻¹⁶']);
  assert.deepEqual(briefs(-(10n ** 30n), 7), ['1.428…·10²⁹']);
  // Nothing follows here, so there are no dots.
  assert.deepEqual([briefs(-(10n ** 12n), 1), briefs(-1, 8_000_000_000), briefs(12_345n * 10n ** 9n, 1), briefs(12_345n * 10n ** 7n, -1)], [['1·10¹²'], ['1.25·10⁻¹⁰'], ['−1.234…·10¹³'], ['1.234…·10¹¹']]);
  const [third, half, root] = [numbersIn([-1n, 3n])[0], numbersIn([-1n, 2n])[0], numbersIn([-2n, 0n, 0n, 1n])[0]];
  assert.deepEqual([shown(third, 5), shown(half, 5), shown(numbersIn([-10n, 1n])[0], 5), shown(root, 11)], ['0.33333…', '0.5', '10', '1.25992104989…']);
  assert.deepEqual([isWhole(third, 40), isWhole(half, 1), isWhole(root, 40)], [false, true, false]);
});

test('a number is spelt so that it comes to the same', () => {
  const names = (...numbers: number[]) => numbersIn(numbers.map(BigInt)).map((root) => spelt(root, 'x'));
  assert.deepEqual(names(-1, -1, 1), ['(1 − √5)/2', '(1 + √5)/2']);
  assert.deepEqual(names(-8, 0, 1), ['−2√2', '2√2']);
  assert.deepEqual(names(-4, 2, 1), ['−1 − √5', '−1 + √5']);
  assert.deepEqual(names(2, 3), ['−2/3']);
  assert.deepEqual(names(-2, 0, 0, 1), ['the only root of x³ − 2']);
  assert.equal(polyText([-1n, 1n, 0n, -3n], 'y'), '−3y³ + y − 1');
  assert.equal(polyText([0n, -5n, 1n], 'x'), 'x² − 5x');
  forAll(gen.record({ a: gen.int(1, 30), b: gen.int(-60, 60), c: gen.int(-60, 60) }), ({ a, b, c }) => {
    for (const root of numbersIn([c, b, a].map(BigInt))) {
      const text = spelt(root, 'x').replaceAll('−', '-');
      const value = text.replace(/(\d*)√(\d+)/g, (_, times: string, inside: string) => `${times || 1}*Math.sqrt(${inside})`);
      // Read by the language itself, which knows nothing of how it was written.
      const [above, under = '1'] = value.split(/\/(?=\d+$)/);
      const sum = above.replace(/[()]/g, '').split(/ (?=[+-] )/).reduce((all, part) => {
        const [front, inside] = part.replace(/ /g, '').split('*Math.sqrt');
        return all + Number(front) * (inside ? Math.sqrt(Number(inside)) : 1);
      }, 0);
      assert.ok(Math.abs(sum / Number(under) - Number(digits(root, 12).replace('−', '-'))) < 1e-9, `${a} ${b} ${c}: ${text}`);
    }
  });
});

test('a window for a curve of one’s own holds all of its points, with room around them and not too much', () => {
  const spotsOf = (text: string) => (findingOf(text) as Extract<Finding, { spots: Spot[] }>).spots;
  for (const text of ['(x^2 + y^2 - 1)^3 = x^2*y^3', '(x - 100)^2 + (y + 3)^2 = 1/1000', 'x^2 = 2 and y^2 = 3', 'y^2 = x^3 - 1000*x']) {
    const spots = spotsOf(text);
    const { x, y, span } = roomFor(spots)!;
    const window = frameAround(x, y, over(span, fraction(500n)), 500, 500);
    const places = spots.map((spot) => placeIn(window, spot)!);
    assert.ok(places.every((place) => place?.every((at) => at > 40 && at < 460)), `${text}: ${places}`);
    const reach = [0, 1].map((i) => Math.max(...places.map((place) => place[i])) - Math.min(...places.map((place) => place[i])));
    assert.ok(Math.max(...reach) > 250, `${text}: ${reach}`);
  }
  assert.equal(roomFor([]), null);
  assert.equal(roomFor(spotsOf('x^2 + y^2 = 0')), null, 'one point has no size');
});
