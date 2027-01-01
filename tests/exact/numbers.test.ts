/**
 * The numbers under the pictures. The whole-number functions are held against published digits and against themselves with more bits, and
 * the quick ones, which share no line with them, against those.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { arcTangent, exponential, logarithm, piBelow, rootBelow, sine, spell, type Ends } from '../../src/exact/numbers/fixed.ts';
import { addDown, addUp, floatsAround, overDown, overUp, powerDown, powerUp, rootDown, rootUp, timesDown, timesUp } from '../../src/exact/numbers/float.ts';
import { common, compare, decimal, fraction, fractionOf, leading, minus, over, plus, raised, readDecimal, times, type Fraction } from '../../src/exact/numbers/fraction.ts';
import { arcNear, expNear, LEFT, logNear, SHARE, sineNear } from '../../src/exact/numbers/functions.ts';
import { forAll } from '../support/property.ts';
import { gen, type Gen } from '../../src/lib/property.ts';

/** Floats of every size, more of them where people work, and the odd ones by name. */
const floats: Gen<number> = (r) => {
  const pick = r();
  if (pick < 0.1) return gen.pick([0, 1, -1, 0.5, 2, 1e-300, 1e300, 5e-324, Number.MAX_VALUE])(r);
  return (r() < 0.5 ? -1 : 1) * (1 + r()) * 2 ** Math.floor((pick < 0.8 ? 20 : 900) * (2 * r() - 1));
};
const holds = (low: number, value: Fraction, high: number) =>
  (low === -Infinity || compare(fractionOf(low), value) <= 0) && (high === Infinity || compare(value, fractionOf(high)) <= 0);

test('sums, products, quotients, powers and roots never leave the ends that they are given', () => {
  forAll(gen.record({ a: floats, b: floats, n: gen.int(1, 9) }), ({ a, b, n }) => {
    const [x, y] = [fractionOf(a), fractionOf(b)];
    assert.ok(holds(addDown(a, b), plus(x, y), addUp(a, b)), 'sum');
    assert.ok(holds(timesDown(a, b), times(x, y), timesUp(a, b)), 'product');
    if (b) assert.ok(holds(overDown(a, b), over(x, y), overUp(a, b)), 'quotient');
    const size = Math.abs(a) % 1e30;
    assert.ok(holds(powerDown(size, n), raised(fractionOf(size), n), powerUp(size, n)), 'power');
    const [low, high] = [rootDown(size, n), rootUp(size, n)];
    assert.ok(compare(raised(fractionOf(low), n), fractionOf(size)) <= 0 && compare(raised(fractionOf(high), n), fractionOf(size)) >= 0, 'root');
    // And they are close: a bound that says nothing would hold as well.
    if (size > 1e-9) assert.ok(high - low <= high * 1e-14 && powerUp(size, n) <= powerDown(size, n) * (1 + 1e-14), 'close');
  });
});

test('a sum that needs no rounding gets none', () => {
  assert.deepEqual([addDown(0.5, 0.25), addUp(0.5, 0.25), addDown(1, -1), timesUp(0, 1e300)], [0.75, 0.75, 0, 0]);
  assert.ok(addDown(1, 2 ** -60) === 1 && addUp(1, 2 ** -60) > 1);
});

test('fractions keep what was written, and floats go around them on both sides', () => {
  forAll(gen.record({ a: gen.int(-1e9, 1e9), b: gen.int(1, 1e9), c: floats }), ({ a, b, c }) => {
    const value = fraction(BigInt(a), BigInt(b));
    const [low, high] = floatsAround(value);
    assert.ok(holds(low, value, high) && high - low <= Math.abs(high) * 1e-15 + 1e-300);
    // The smallest floats have few digits left, and one of them may be missed by one.
    if (Math.abs(c) > 1e-290) assert.deepEqual(floatsAround(fractionOf(c)), [c, c]);
    else assert.ok(holds(floatsAround(fractionOf(c))[0], fractionOf(c), floatsAround(fractionOf(c))[1]));
    assert.equal(compare(times(value, fraction(BigInt(b))), fraction(BigInt(a))), 0);
  });
  assert.deepEqual(readDecimal('0.10'), fraction(1n, 10n));
  assert.deepEqual(readDecimal('.5'), minus(fraction(1n), fraction(1n, 2n)));
});

test('the largest common divisor of long numbers is that of the slow way', () => {
  const slow = (a: bigint, b: bigint): bigint => (b ? slow(b, a % b) : a < 0n ? -a : a);
  // Of any length up to some 700 bits, and often with much in common.
  const long: Gen<bigint> = (r) => Array.from({ length: Math.floor(r() * 16) }).reduce<bigint>((n) => (n << 45n) + BigInt(Math.floor(r() * 2 ** 45)), 0n) * (r() < 0.5 ? -1n : 1n);
  forAll(gen.record({ a: long, b: long, c: long }), ({ a, b, c }) => {
    for (const [one, other] of [[a, b], [a * c, b * c], [a * c + 1n, a], [a * b, b]]) assert.equal(common(one, other), slow(one, other));
  }, { runs: 300 });
  // Neighbours in the row of Fibonacci take the most steps, each with a quotient of one.
  let [a, b] = [1n, 1n];
  for (let i = 0; i < 900; i++) [a, b] = [b, a + b];
  assert.equal(common(a * 77n, b * 91n), slow(a * 77n, b * 91n));
});

test('first digits are cut off, and the last of others is rounded', () => {
  assert.deepEqual([[2n, 3n], [-2n, 3n], [-1n, 1000n], [1n, 200n], [19n, 2n]].map(([a, b]) => decimal(fraction(a, b), 2)), ['0.67', '−0.67', '0.00', '0.01', '9.50']);
  assert.deepEqual([[2n, 3n], [-2n, 3n], [-1n, 1000n], [5n, 1n]].map(([a, b]) => leading(fraction(a, b), 2)), ['0.66', '−0.66', '−0.00', '5.00']);
  assert.equal(leading(fraction(19n, 10n), 0), '1');
});

test('π, e, ln 2 and arctan 2 have the digits that are published', () => {
  const digits = (value: bigint, bits: number) => String((value * 10n ** 50n) >> BigInt(bits));
  const one = 1n << 200n;
  assert.equal(digits(piBelow(200), 200), '314159265358979323846264338327950288419716939937510');
  const middle = ({ low, high }: Ends) => digits((low! + high!) >> 1n, 200);
  assert.equal(middle(exponential(one, 200)), '271828182845904523536028747135266249775724709369995');
  assert.equal(middle(logarithm(2n * one, 200)), '69314718055994530941723212145817656807550013436025');
  assert.equal(middle(arcTangent(2n * one, 200)), '110714871779409050301706546017853704007004764540143');
  assert.equal(middle(sine(one, 0, 200)), '84147098480789650665250232163029899962256306079837');
});

const FUNCTIONS: Record<string, (x: bigint, bits: number) => Ends> = {
  exp: exponential, log: logarithm, atan: arcTangent, sin: (x, bits) => sine(x, 0, bits), cos: (x, bits) => sine(x, 1, bits),
};

test('with more bits a function comes to a number within the ends that fewer gave, and those are next to each other', () => {
  const number = gen.record({ size: gen.int(1, 2 ** 40), by: gen.int(0, 60), sign: gen.pick([1n, -1n]), name: gen.pick(Object.keys(FUNCTIONS)) });
  forAll(number, ({ size, by, sign, name }) => {
    const x = (BigInt(size) << 64n) >> BigInt(by) || 1n;
    const at = name === 'log' ? x : sign * x;
    if (name === 'exp' && Math.abs(size / 2 ** by) > 2000) return;
    const [few, many] = [FUNCTIONS[name](at, 64), FUNCTIONS[name](at << 100n, 164)];
    assert.ok(few.low! << 100n <= many.high! && many.low! <= few.high! << 100n);
    const wide = few.high! - few.low!;
    assert.ok(wide <= 2n || (name === 'exp' && wide <= (few.high! >> 60n) + 2n), `${wide} units apart`);
  });
});

test('sine and cosine, power and logarithm belong together', () => {
  const bits = 120;
  const one = 1n << BigInt(bits);
  forAll(gen.int(-(2 ** 45), 2 ** 45), (n) => {
    const x = BigInt(n) << 90n;
    const [s, c] = [sine(x, 0, bits).low!, sine(x, 1, bits).low!];
    const apart = s * s + c * c - one * one;
    assert.ok((apart < 0n ? -apart : apart) < one << 4n);
    const near = BigInt(n) << 80n;
    const back = logarithm(exponential(near, bits).low! || 1n, bits).low! - near;
    if (near > -(one << 3n) && near < one << 6n) assert.ok((back < 0n ? -back : back) < 1n << 16n);
  });
});

test('whole roots are the largest that fit', () => {
  forAll(gen.record({ a: gen.int(0, 2 ** 50), b: gen.int(1, 2 ** 50), n: gen.int(2, 7) }), ({ a, b, n }) => {
    const x = BigInt(a) * BigInt(b);
    const root = rootBelow(x, n);
    assert.ok(root ** BigInt(n) <= x && (root + 1n) ** BigInt(n) > x);
  });
});

test('the quick functions are off by less than they say, by a quarter of it at most', () => {
  const BITS = 160;
  const wide = (x: number) => {
    const { over: up, under } = fractionOf(x);
    return (up << BigInt(BITS)) / under;
  };
  const check = (name: string, x: number, value: number, extra = 0) => {
    const { low, high } = FUNCTIONS[name](wide(x), BITS);
    const slack = wide((Math.abs(value) * SHARE + extra) / 4) + 4n;
    assert.ok(wide(value) >= low! - slack && wide(value) <= high! + slack, `${name}(${x})`);
  };
  // Only numbers whose last bit is still one of the bits that are kept.
  forAll(gen.record({ x: gen.float(-1, 1), far: gen.int(0, 28), near: gen.int(-40, 9) }), ({ x, far, near }) => {
    const angle = x * 2 ** far;
    check('sin', angle, sineNear(angle, 0), LEFT);
    check('cos', angle, sineNear(angle, 1), LEFT);
    const size = x * 2 ** near;
    check('atan', size, arcNear(size));
    check('exp', x * 2 ** Math.min(near, 6), expNear(x * 2 ** Math.min(near, 6)));
    if (size) check('log', Math.abs(size), logNear(Math.abs(size)));
    check('log', 1 + x * 2 ** Math.min(near, -2), logNear(1 + x * 2 ** Math.min(near, -2)));
  });
  // Close to zero an angle, its sine and its arc are the same, down to the smallest number there is.
  for (let x = 0.0001; x > 0; x /= 7.3) for (const near of [(of: number) => sineNear(of, 0), arcNear]) assert.ok(Math.abs(near(x) / x - 1) <= x * x + SHARE / 4 && near(-x) === -near(x), `at ${x}`);
  assert.deepEqual([arcNear(0), sineNear(0, 0), logNear(1), expNear(0)], [0, 0, 0, 1]);
  assert.ok(Math.abs(logNear(5e-324) + 744.4400719213812) < 1e-12 && Math.abs(expNear(-700) / 9.85967654375977e-305 - 1) < 1e-13);
});

test('a number is spelled with the digits that count, and never beyond it', () => {
  const said = (value: Fraction, up: boolean) => spell((value.over << 100n) / value.under, 100, up);
  assert.deepEqual([said(fraction(1n, 3n), false), said(fraction(1n, 3n), true)], ['0.3333', '0.3334']);
  assert.deepEqual([said(fraction(-2n, 3n), false), said(fraction(-2n, 3n), true)], ['−0.6667', '−0.6666']);
  assert.deepEqual([said(fraction(12n), false), said(fraction(99999n), true), said(fraction(0n), true)], ['12', '100000', '0']);
  assert.deepEqual([said(fraction(1n, 1n << 80n), false), said(fraction(10n ** 9n), false)], ['8.271 × 10⁻²⁵', '1 × 10⁹']);
});
