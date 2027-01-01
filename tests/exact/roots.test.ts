/**
 * Polynomials are taken apart and their roots found, and each answer is held against a second way to it: factors against a search through
 * all that could divide, roots against the chain of Sturm, digits against published ones.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { factorsOf } from '../../src/exact/curve/factor.ts';
import { byTimes, degree, minus, plus, primitive, quotient, remainder, scaled, shared, signOf, slopeOf, times, trimmed, valueAt, type Poly } from '../../src/exact/curve/poly.ts';
import { digits, highOf, isRootOf, lowOf, narrow, numbersIn, order, rootsOf, rootsWithin } from '../../src/exact/curve/roots.ts';
import { compare, fraction, minus as less, type Fraction } from '../../src/exact/numbers/fraction.ts';
import { forAll, gen, type Gen } from '../support/property.ts';

const poly = (...numbers: number[]): Poly => trimmed(numbers.map(BigInt));
const anyPoly = (longest: number, size: number): Gen<Poly> => (random) => poly(...gen.array(gen.int(-size, size), 2, longest + 1)(random));
const product = (parts: readonly Poly[]) => parts.reduce(times, [1n]);
const divisorsOf = (n: bigint) => {
  const size = n < 0n ? -n : n;
  const found: bigint[] = [];
  for (let by = 1n; by <= size; by++) if (size % by === 0n) found.push(by, -by);
  return found;
};

/** Whether a polynomial has a factor of degree one or two, after Kronecker: its values divide those of the whole. */
function hasShortFactor(p: Poly): boolean {
  const places = [0n, 1n, -1n];
  const values = places.map((x) => valueAt(p, fraction(x)));
  if (values.some((value) => !value)) return true;
  const [zero, one, below] = values.map(divisorsOf);
  for (const c of zero) for (const up of one) {
    for (const line of [poly(Number(c), Number(up - c))]) if (degree(line) === 1 && quotient(p, primitive(line))) return true;
    if (degree(p) < 4) continue;
    for (const down of below) {
      const [twiceA, twiceB] = [up + down - 2n * c, up - down];
      if (twiceA && !(twiceA % 2n) && !(twiceB % 2n) && quotient(p, primitive([c, twiceB / 2n, twiceA / 2n]))) return true;
    }
  }
  return false;
}

/** The number of roots between two places that are none, by the chain of Sturm. */
function rootsBetween(p: Poly, low: Fraction, high: Fraction): number {
  const chain = [p, slopeOf(p)];
  while (degree(chain.at(-1)!) > 0) {
    const rest = remainder(chain.at(-2)!, chain.at(-1)!);
    if (!rest.length) break;
    chain.push(scaled(primitive(rest), rest.at(-1)! < 0n ? 1n : -1n));
  }
  const changes = (x: Fraction) => chain.map((one) => signOf(valueAt(one, x))).filter(Boolean).filter((sign, i, all) => i && sign !== all[i - 1]).length;
  return changes(low) - changes(high);
}

test('factors multiply up to the whole, and none of them has a shorter one in it', () => {
  forAll(gen.array(anyPoly(3, 5), 1, 3), (parts) => {
    const whole = product(parts);
    if (degree(whole) < 1) return;
    const factors = factorsOf(whole);
    const back = product(factors.flatMap(({ poly, times }) => new Array<Poly>(times).fill(poly)));
    assert.deepEqual(back, primitive(whole));
    for (const { poly } of factors) assert.ok(degree(poly) < 2 || degree(poly) > 5 || !hasShortFactor(poly), `${poly} can be split`);
  }, { runs: 300 });
});

test('what falls apart around every prime but not in whole numbers stays whole', () => {
  // The least polynomials of √2 + √3, of √2 + √3 + √5, and of the twelfth and the fifteenth root of one.
  const whole = [poly(1, 0, -10, 0, 1), poly(576, 0, -960, 0, 352, 0, -40, 0, 1), poly(1, 0, -1, 0, 1), poly(1, -1, 0, 1, -1, 1, 0, -1, 1)];
  for (const one of whole) assert.deepEqual(factorsOf(one), [{ poly: one, times: 1 }]);
  assert.deepEqual(new Set(factorsOf(product([...whole, whole[1], whole[1]])).map(({ poly, times }) => `${poly} ${times}`)), new Set(whole.map((one, i) => `${one} ${i === 1 ? 3 : 1}`)));
  // x¹⁰⁵ − 1 has one factor for each number that divides 105, and in one of them there is a 2.
  const circle = factorsOf([-1n, ...new Array<bigint>(104).fill(0n), 1n]);
  assert.deepEqual(circle.map(({ poly }) => degree(poly)).sort((a, b) => a - b), [1, 2, 4, 6, 8, 12, 24, 48]);
  assert.ok(circle.at(-1) && circle.some(({ poly }) => poly.includes(-2n)));
});

test('parts are told apart by how often their roots occur', () => {
  const [a, b, c] = [poly(-1, 1), poly(1, 0, 1), poly(-5, 0, 0, 2)];
  assert.deepEqual(byTimes(scaled(product([a, b, b, c, c, c]), -6n)), [a, b, c]);
  forAll(gen.record({ a: anyPoly(3, 6), b: anyPoly(3, 6), c: anyPoly(2, 6) }), ({ a, b, c }) => {
    const both = shared(times(a, c), times(b, c));
    assert.ok(!c.length || quotient(both, primitive(c)) !== null || !a.length || !b.length);
    if (both.length) for (const one of [times(a, c), times(b, c)]) assert.ok(quotient(one, both));
  });
});

test('there are as many roots as the chain of Sturm counts, each in a stretch of its own', () => {
  forAll(anyPoly(9, 12), (p) => {
    if (degree(p) < 1) return;
    const roots = numbersIn(p);
    const far = fraction(1000n);
    assert.equal(roots.length, rootsBetween(p, less(fraction(0n), far), far));
    roots.forEach((root, i) => {
      assert.ok(isRootOf(root, p));
      narrow(root, 20);
      if (root.exact) return assert.equal(valueAt(p, root.exact), 0n);
      assert.equal(rootsBetween(root.poly, lowOf(root), highOf(root)), 1);
      if (i) assert.ok(order(roots[i - 1], root) < 0 && compare(lowOf(roots[i - 1]), highOf(root)) < 0);
    });
  }, { runs: 300 });
});

test('between any two places there are as many roots as the chain of Sturm says', () => {
  const place = gen.record({ over: gen.int(-60, 60), under: gen.int(1, 9) });
  forAll(gen.record({ p: anyPoly(8, 9), one: place, other: place }), ({ p, one, other }) => {
    if (degree(p) < 1) return;
    // Every root once, for that is what the quick way asks for.
    const once = byTimes(p).reduce(times, [1n]);
    const [low, high] = [one, other].map(({ over, under }) => fraction(BigInt(over), BigInt(under))).sort(compare);
    if ([low, high].some((end) => !valueAt(once, end))) return;
    const far = fraction(10_000n);
    assert.equal(rootsWithin(once, low, high), compare(low, high) ? rootsBetween(once, low, high) : 0);
    assert.equal(rootsWithin(once, null, high), rootsBetween(once, less(fraction(0n), far), high));
    assert.equal(rootsWithin(once, low, null), rootsBetween(once, low, far));
  }, { runs: 400 });
  // Halving comes upon two of these exactly, and they still count once.
  assert.equal(rootsWithin(product([poly(0, 1), poly(-1, 2), poly(1, 2), poly(-3, 4)]), fraction(-1n), fraction(1n)), 4);
});

test('roots that all but touch are told apart, and equal ones are not', () => {
  // x⁹ − 2(10x − 1)²: two of its roots are less than 10⁻⁴ from each other.
  const close = minus([...new Array<bigint>(9).fill(0n), 1n], scaled(times(poly(-1, 10), poly(-1, 10)), 2n));
  const [first, second] = numbersIn(close);
  assert.ok(order(first, second) < 0);
  assert.deepEqual([first, second].map((root) => digits(root, 4)), ['0.0999', '0.1000']);
  const twenty = product(Array.from({ length: 20 }, (_, i) => poly(-i - 1, 1)));
  assert.deepEqual(numbersIn(twenty).map((root) => digits(root, 0)), Array.from({ length: 20 }, (_, i) => String(i + 1)));
  // Changed in its 2⁻²³rd part, as Wilkinson did, ten of these are no longer there.
  assert.equal(numbersIn(minus(scaled(twenty, 2n ** 23n), [...new Array<bigint>(19).fill(0n), 1n])).length, 10);
  assert.equal(order(numbersIn(poly(-2, 0, 1))[1], numbersIn(times(poly(-2, 0, 1), poly(7, 1)))[2]), 0);
});

test('the digits are the published ones', () => {
  const root = (at: number, ...numbers: number[]) => rootsOf(poly(...numbers)).at(at)!;
  assert.equal(digits(root(1, -2, 0, 1), 60), '1.414213562373095048801688724209698078569671875376948073176679');
  assert.equal(digits(root(1, -1, -1, 1), 50), '1.61803398874989484820458683436563811772030917980576');
  assert.equal(digits(root(0, -2, 0, 0, 1), 40), '1.2599210498948731647672106072782283505702');
  assert.equal(digits(root(0, -1, -1, 0, 1), 30), '1.324717957244746025960908854478');
  assert.equal(digits(root(0, -2, 0, 1), 5), '−1.41421');
  assert.deepEqual(plus(poly(1, 2), poly(-1, -2)), []);
});
