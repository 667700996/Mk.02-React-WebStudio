/**
 * Curves of which the shape is known beforehand, by construction or by counting pixels, and curves of which it is not: those are looked
 * at from the side, slanted and moved, and must stay what they are.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { meeting } from '../../src/exact/curve/meet.ts';
import { besides, columnAt, ratioOf, resultant, shared, size, times, turned, type Plane, type Ratio } from '../../src/exact/curve/plane.ts';
import { degree, signOf, trimmed, valueAt } from '../../src/exact/curve/poly.ts';
import { digits, highOf, lowOf, narrow } from '../../src/exact/curve/roots.ts';
import { shapeOf, type Shape } from '../../src/exact/curve/shape.ts';
import { findingOf } from '../../src/exact/curve/tell.ts';
import { ABOVE, AT, BELOW, parse, termsOf } from '../../src/exact/formula/parse.ts';
import { isNumber } from '../../src/exact/formula/terms.ts';
import { compare, fraction, over, ZERO, type Fraction } from '../../src/exact/numbers/fraction.ts';
import { frameAround } from '../../src/exact/plot/frames.ts';
import { machinesFor, picture } from '../../src/exact/plot/picture.ts';
import { NOTHING } from '../../src/exact/plot/settle.ts';
import { taped } from '../../src/exact/plot/tape.ts';
import { forAll, gen, type Gen } from '../support/property.ts';

const asked = (text: string) => ratioOf(termsOf(parse(text, true).condition)[0]) as Ratio;
const read = (text: string) => asked(text).plane;
const facts = ({ pieces, closed, lone, parts }: Shape) => ({ pieces, closed, lone, parts });
const line = (a: number, b: number, c: number) => read(`${a}x + ${b}y + ${c} = 0`);

type Line = { a: number; b: number; c: number };
const anyLine: Gen<Line> = (random) => {
  const { a, b, c } = gen.record({ a: gen.int(-3, 3), b: gen.int(-3, 3), c: gen.int(-4, 4) })(random);
  return a || b ? { a, b, c } : { a: 1, b: 0, c };
};
/** The point of two lines, after Cramer, or null if they are side by side. */
function cross(one: Line, other: Line): string | null {
  const by = one.a * other.b - other.a * one.b;
  if (!by) return null;
  const [x, y] = [one.b * other.c - other.b * one.c, other.a * one.c - one.a * other.c].map((n) => fraction(BigInt(n), BigInt(by)));
  return `${x.over}/${x.under} ${y.over}/${y.under}`;
}
const isSame = (one: Line, other: Line) => !(one.a * other.b - other.a * one.b || one.a * other.c - other.a * one.c || one.b * other.c - other.b * one.c);
const different = (lines: Line[]) => lines.filter((one, i) => !lines.slice(0, i).some((other) => isSame(one, other)));
const drawn = (lines: Line[]) => lines.map(({ a, b, c }) => line(a, b, c)).reduce(times, [[1n]]);

test('bundles of lines meet where Cramer says, and cut the plane into as many parts as Euler counts', () => {
  forAll(gen.record({ some: gen.array(anyLine, 1, 3), others: gen.array(anyLine, 1, 3) }), ({ some, others }) => {
    const [one, two] = [different(some), different(others).filter((line) => !some.some((other) => isSame(line, other)))];
    const points = meeting(drawn(one), drawn(two))!;
    const known = new Set(one.flatMap((a) => two.flatMap((b) => cross(a, b) ?? [])));
    assert.deepEqual(new Set(points.map(({ x, y }) => `${x.exact!.over}/${x.exact!.under} ${y.exact!.over}/${y.exact!.under}`)), known);
    assert.equal(points.length, known.size);
    const all = [...one, ...two];
    const through = new Map<string, Set<number>>();
    all.forEach((a, i) => all.slice(0, i).forEach((b, j) => {
      const at = cross(a, b);
      if (at) through.set(at, (through.get(at) ?? new Set()).add(i).add(j));
    }));
    const shape = shapeOf(drawn(all));
    assert.equal(shape.parts, 1 + all.length + [...through.values()].reduce((sum, { size }) => sum + size - 1, 0));
    assert.equal(shape.dots.filter(({ isSingular }) => isSingular).length, through.size);
  }, { runs: 60 });
});

/** The same curve with x + ky + a in the place of x and y + b in that of y. */
function slanted(f: Plane, k: number, a: number, b: number): Plane {
  const [x, y]: Plane[] = [[[BigInt(a), 1n], [BigInt(k)]], [[BigInt(b)], [1n]]];
  const cut = (g: Plane): Plane => {
    const rows = g.map((row) => trimmed([...row]));
    while (rows.length && !rows.at(-1)!.length) rows.pop();
    return rows;
  };
  const add = (f: Plane, g: Plane): Plane => cut(Array.from({ length: Math.max(f.length, g.length) }, (_, i) => Array.from({ length: Math.max(f[i]?.length ?? 0, g[i]?.length ?? 0) }, (_, j) => (f[i]?.[j] ?? 0n) + (g[i]?.[j] ?? 0n))));
  return f.reduceRight<Plane>((sum, row) => add(times(sum, y), row.reduceRight<Plane>((all, n) => add(times(all, cut(x as Plane)), n ? [[n]] : []), [])), []);
}
const anyPlane = (high: number): Gen<Plane> => (random) => {
  const rows = Array.from({ length: high + 1 }, (_, i) => trimmed(gen.array(gen.int(-3, 3), high + 1 - i, high + 1 - i)(random).map(BigInt)));
  while (rows.length && !rows.at(-1)!.length) rows.pop();
  return rows;
};

test('a curve keeps its shape when it is looked at from the side, slanted or moved', () => {
  forAll(gen.record({ f: gen.pick([2, 3, 3, 4]), k: gen.int(-2, 2), a: gen.int(-2, 2), b: gen.int(-2, 2), seed: anyPlane(4), small: anyPlane(3), least: anyPlane(2), twice: gen.pick([false, false, true]) }), ({ f, k, a, b, seed, small, least, twice }) => {
    const plain = [least, small, seed][f - 2];
    if (!plain.length || !size(plain)) return;
    // Something times itself has corners and crossings without number unless it is taken once.
    const curve = twice ? times(least.length ? least : [[1n]], small.length ? small : [[1n]]) : plain;
    if (!size(curve)) return;
    const shape = facts(shapeOf(curve));
    assert.deepEqual(facts(shapeOf(turned(curve))), shape, 'from the side');
    assert.deepEqual(facts(shapeOf(slanted(curve, k, a, b))), shape, 'slanted');
  }, { runs: 60 });
});

test('curves with a name have the shape that books give them', () => {
  const known: [string, pieces: number, closed: number, lone: number, parts: number, singular: number][] = [
    ['y^2 = x^3 − x', 2, 1, 0, 3, 0],
    ['y^2 = x^3', 1, 0, 0, 2, 1],
    ['y^2 = x^3 − x^2', 2, 0, 1, 2, 1],
    ['(x^2 + y^2)^2 = 2(x^2 − y^2)', 1, 1, 0, 3, 1],
    ['(x^2 + y^2 − 1)^3 = x^2 y^3', 1, 1, 0, 2, 4],
    ['(x^2 + y^2)^3 = 4x^2 y^2', 1, 1, 0, 5, 1],
    ['x^4 + y^4 = 1 + 3x^2 y^2', 4, 0, 0, 5, 0],
    // Four ovals are the most that a curve of the fourth degree can have, as Harnack proved.
    ['(x^2 + 4y^2 − 4)(4x^2 + y^2 − 4) = −1/2', 4, 4, 0, 5, 0],
    ['x(x − 1)(x + 1) = 0', 3, 0, 0, 4, 0],
    ['x^2 + y^2 = 0', 1, 0, 1, 1, 1],
    ['x^2 + y^2 = −1', 0, 0, 0, 1, 0],
  ];
  for (const [text, pieces, closed, lone, parts, singular] of known) {
    const shape = shapeOf(read(text));
    assert.deepEqual([facts(shape), shape.dots.filter(({ isSingular }) => isSingular).length], [{ pieces, closed, lone, parts }, singular], text);
  }
});

test('an upright line names every point at which it is met, and lines without a point are counted', () => {
  const names = (text: string) => shapeOf(read(text)).dots.flatMap(({ name }) => (name ? [`${digits(name.x, 2)} ${digits(name.y, 2)}`] : []));
  assert.deepEqual(names('(x − 1)(y − x^3)(y − 2) = 0'), ['1.00 1.00', '1.00 2.00', '1.25 2.00']);
  assert.deepEqual(names('(x − 1)(x^2 + y^2 − 4) = 0'), ['−2.00 0.00', '1.00 −1.73', '1.00 1.73', '2.00 0.00']);
  // Four that go on for ever and touch nothing, and beside them a circle.
  assert.deepEqual(facts(shapeOf(read('(y − 1)(y − 2)(y − 3)(y − 4)(x^2 + (y + 5)^2 − 1) = 0'))), { pieces: 5, closed: 1, lone: 0, parts: 6 });
});

test('an edge is where the answer changes, and only there', () => {
  const edge = (text: string, signs: number) => shapeOf(read(`${text} = 0`), signs);
  const cases: [string, number, number, number, number][] = [
    // A line that is counted twice: nothing changes there if the line itself is let in, and only the line does if it is left out.
    ['(x − y)^2', AT | ABOVE, 0, 0, 1], ['(x − y)^2', BELOW, 0, 0, 1], ['(x − y)^2', ABOVE, 1, 0, 2], ['(x − y)^2', AT | BELOW, 1, 0, 2],
    // Above the axis there is a gap in the half plane, below it there is none.
    ['x^2 y', ABOVE, 1, 0, 3], ['x^2 y', BELOW, 1, 0, 3], ['(x^2 + y^2 − 1)(x − 5)^2', ABOVE, 2, 1, 3], ['(x^2 + y^2 − 1)(x − 5)^2', BELOW, 1, 1, 2],
    // A point alone belongs to it only if it is let in or left out against all around it.
    ['x^2 + y^2', ABOVE, 1, 0, 1], ['x^2 + y^2', AT | ABOVE, 0, 0, 1], ['y^2 − x^3 + x^2', AT | ABOVE, 1, 0, 2], ['y^2 − x^3 + x^2', ABOVE, 2, 0, 2],
  ];
  for (const [text, signs, pieces, closed, parts] of cases) {
    const shape = edge(text, signs);
    assert.deepEqual([shape.pieces, shape.closed, shape.parts], [pieces, closed, parts], `${text} ${signs}`);
  }
  assert.deepEqual(edge('x^2 y', ABOVE).dots.map(({ left, right, upright }) => [left, right, upright]), [[1, 1, 1]]);
});

test('what is left out has the same edge as what is let in', () => {
  const square = (f: Plane) => times(f, f);
  forAll(gen.record({ f: anyPlane(3), g: anyPlane(1), signs: gen.int(1, 6) }), ({ f, g, signs }) => {
    if (!size(f) || !size(g)) return;
    const both = times(f, square(g));
    const all = facts(shapeOf(both, signs));
    assert.deepEqual(facts(shapeOf(both, 7 - signs)), all, 'all others');
    assert.deepEqual(facts(shapeOf(turned(both), signs)), all, 'from the side');
    const mirrored = (signs & AT) | (signs & BELOW ? ABOVE : 0) | (signs & ABOVE ? BELOW : 0);
    assert.deepEqual(facts(shapeOf(times(both, [[-3n]]), mirrored)), all, 'with the other sign');
    // Three times the same curve says no more than once, and one that is only counted twice can but add to the edge.
    assert.deepEqual(facts(shapeOf(times(f, square(f)), signs)), facts(shapeOf(f, signs)));
    if (signs === AT || signs === (BELOW | ABOVE)) assert.deepEqual(all, facts(shapeOf(both)));
  }, { runs: 60 });
});

test('the empty pixels of the proven picture fall into the same parts', () => {
  for (const [text, span] of [['y^2 = x^3 − x', 5], ['(x^2 + y^2)^2 = 2(x^2 − y^2)', 3], ['(x^2 + y^2)^3 = 4x^2 y^2', 2], ['(x^2 + 4y^2 − 4)(4x^2 + y^2 − 4) = −1/2', 5], ['x y (x + y − 1) = 1/50', 4], ['(y − x^2)(y^2 + x^2 − 2)(y − 1/2) = 0', 5]] as const) {
    const [width, height] = [160, 160];
    const frame = frameAround(ZERO, ZERO, over(fraction(BigInt(span)), fraction(BigInt(height))), width, height);
    const isEmpty = new Uint8Array(width * height);
    for (const block of picture(frame, machinesFor(taped(text), frame))) {
      if (block?.verdict === NOTHING) for (let y = block.y; y < Math.min(height, block.y + block.size); y++) isEmpty.fill(1, y * width + block.x, y * width + Math.min(width, block.x + block.size));
    }
    let parts = 0;
    for (let start = 0; start < isEmpty.length; start++) {
      if (!isEmpty[start]) continue;
      const waiting = [start];
      let count = 0;
      for (let at = waiting.pop(); at !== undefined; at = waiting.pop()) {
        if (!isEmpty[at]) continue;
        isEmpty[at] = 0;
        count++;
        if (at % width) waiting.push(at - 1);
        if ((at + 1) % width) waiting.push(at + 1);
        waiting.push(at - width, at + width);
      }
      // Close to a crossing a pixel or two can be shut in between the branches.
      if (count > 4) parts++;
    }
    assert.equal(shapeOf(read(text)).parts, parts, text);
  }
});

test('what happens far outside a picture is counted as well', () => {
  // The line and the parabola cross at (0, 0), and once more at (3, 9).
  const curve = '(y − x^2)(y^2 + x^2 − 2)(x − y/3) = 0';
  assert.equal(shapeOf(read(curve)).parts, 9);
  assert.deepEqual(meeting(read('y = 1000000 x'), read('y = x^2'))!.map(({ y }) => digits(y, 0)), ['0', '1000000000000']);
});

test('points in common are on both curves, and as many as there have to be', () => {
  const points = meeting(read('x^2 + y^2 = 4'), read('y = x^3 − x'))!;
  assert.deepEqual(points.map(({ x, y }) => [digits(x, 20), digits(y, 20)]), [['−1.41421356237309504880', '−1.41421356237309504880'], ['1.41421356237309504880', '1.41421356237309504880']]);
  assert.equal(meeting(read('x^2 + y^2 = 1'), read('x^2 + y^2 = 4'))!.length, 0);
  assert.equal(meeting(read('x y = 1'), read('x^2 y = x')), null);
  // Nine is what Bézout allows for two cubics, and here all nine are real.
  assert.equal(meeting(read('x^3 = x + y/10'), read('y^3 = y + x/10'))!.length, 9);
  forAll(gen.record({ f: anyPlane(3), g: anyPlane(2) }), ({ f, g }) => {
    if (!size(f) || !size(g)) return;
    const points = meeting(f, g);
    if (!points) return assert.ok(size(shared(f, g)) > 0);
    assert.ok(points.length <= size(f) * size(g));
    assert.equal(meeting(turned(g), turned(f))!.length, points.length);
    for (const { x, y } of points) {
      for (const one of [x, y]) narrow(one, 60);
      // In a box so small both come close to zero, measured by how large their numbers are.
      const [a, b] = [x, y].map((root) => Number(lowOf(root).over) / Number(lowOf(root).under));
      for (const one of [f, g]) assert.ok(Math.abs(one.reduce((sum, row, i) => sum + row.reduce((all, n, j) => all + Number(n) * a ** j, 0) * b ** i, 0)) < 1e-9 * (1 + Math.abs(a) + Math.abs(b)) ** 3);
      assert.ok(compare(lowOf(x), highOf(x)) <= 0);
    }
  }, { runs: 80 });
});

test('the resultant is that of every single column', () => {
  forAll(gen.record({ f: anyPlane(3), g: anyPlane(3), x: gen.int(-5, 5) }), ({ f, g, x }) => {
    if (f.length < 2 || g.length < 2) return;
    const at = fraction(BigInt(x));
    const [a, b] = [columnAt(f, at), columnAt(g, at)];
    if (a.length < f.length || b.length < g.length) return;
    const here = resultant([...a.map((n) => trimmed([n]))], [...b.map((n) => trimmed([n]))]);
    const all = resultant(f, g);
    assert.equal(all.reduceRight((sum, n) => sum * BigInt(x) + n, 0n), here[0] ?? 0n);
    assert.ok(degree(all) <= size(f) * size(g));
  });
});

test('a quotient has the curve of its upper part where nothing falls out, and an edge where its sign changes', () => {
  const whole = (text: string) => { const finding = findingOf(text); return finding.kind === 'none' ? finding.why : 'facts' in finding ? [finding.facts, finding.spots.length] : finding.kind; };
  for (const [divided, same] of [
    ['y = 1/x', 'x y = 1'], ['y = (x^2 − 1)/(x^2 + 1)', 'y(x^2 + 1) = x^2 − 1'], ['y = −2/(3 − x^2)', 'y(3 − x^2) = −2'], ['x^−2 = y', 'x^2 y = 1'],
    ['y < 1/x', 'x(x y − 1) < 0'], ['1/(x − y) > 0', 'x > y'], ['1/x != 1/y', 'x y(y − x) != 0'], ['1/(1/x) > 0', 'x > 0'],
  ]) assert.deepEqual(whole(divided), whole(same), divided);
  // The line of the first one runs through the only point of it at which nothing has a value.
  for (const text of ['(x/y)^−3 = 8', 'y = x^2/x', '(x^2 + y^2)/x = 0', 'x/x = 1', 'y <= 1/x', '0/x = 0', 'x = 1/(1/x)']) assert.equal(whole(text), 'gaps', text);
  // Every part that both have is gone, and what is left has none of them any more.
  forAll(gen.record({ kept: gen.array(anyLine, 0, 3), gone: gen.array(anyLine, 1, 2), times: gen.int(1, 3) }), ({ kept, gone, times: often }) => {
    const left = kept.filter((one) => !gone.some((other) => isSame(one, other)));
    const all = [...left, ...gone.flatMap((one) => Array.from({ length: often }, () => one))];
    const rest = besides(drawn(all), drawn(gone));
    assert.equal(size(rest), left.length);
    assert.ok(!left.length || size(shared(rest, drawn(left))) === left.length);
  }, { runs: 60 });
});

test('a quotient has the value of what it stands for, and its poles are all places without one', () => {
  const anyTerm = (depth: number): Gen<string> => (random) => {
    if (!depth) return gen.pick(['x', 'y', '2', '−3', '1/2'])(random);
    const [a, b] = [anyTerm(depth - 1)(random), anyTerm(depth - 1)(random)];
    return gen.pick([`(${a}) + (${b})`, `(${a}) − (${b})`, `(${a})·(${b})`, `(${a})/(${b})`, `(${a})^2`, `(${a})^−1`])(random);
  };
  const valueOf = (f: Plane, x: Fraction, y: Fraction) => signOf(valueAt(columnAt(f, x), y));
  forAll(gen.record({ text: anyTerm(3), x: gen.int(-4, 4), y: gen.int(-4, 4) }), ({ text, x, y }) => {
    const { condition, terms } = parse(`${text} = 0`, true);
    const [term] = termsOf(condition);
    const ratio = ratioOf(term);
    if (typeof ratio === 'string') return;
    const at = [fraction(BigInt(x)), fraction(BigInt(y))] as const;
    const value = terms.at(term, ...at);
    const isDefined = isNumber(value);
    assert.equal(valueOf(ratio.poles, ...at) !== 0, isDefined, text);
    if (isDefined) assert.equal(signOf(BigInt(valueOf(ratio.plane, ...at) * valueOf(ratio.below, ...at))), signOf(value.value!.over), text);
  }, { runs: 400 });
});
