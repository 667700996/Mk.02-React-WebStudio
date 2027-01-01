/**
 * From what is written to what is meant: formulas are made at random together with what they ought to come to, and the slopes that a
 * formula is given are held against the change it really makes.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { findingOf } from '../../src/exact/curve/tell.ts';
import { ABOVE, AT, BELOW, FormulaError, parse, termsOf, type Condition } from '../../src/exact/formula/parse.ts';
import { print } from '../../src/exact/formula/print.ts';
import { createTerms, isNumber, type Term } from '../../src/exact/formula/terms.ts';
import { compare, fraction, isWithin, lengthOf, over, plus, raised, times, type Fraction } from '../../src/exact/numbers/fraction.ts';
import { forAll, gen, type Gen } from '../support/property.ts';

/** A text, and the fraction it stands for at a point. */
type Written = { text: string; value: (x: Fraction, y: Fraction) => Fraction };
const [zero, two] = [fraction(0n), fraction(2n)];
const negative = (a: Fraction) => times(fraction(-1n), a);

const written = (depth: number): Gen<Written> => (r) => {
  if (depth === 0) {
    const n = gen.int(0, 9)(r);
    return gen.pick<Written>([{ text: 'x', value: (x) => x }, { text: 'y', value: (_, y) => y }, { text: String(n), value: () => fraction(BigInt(n)) }, { text: `0.${n}`, value: () => fraction(BigInt(n), 10n) }])(r);
  }
  const [a, b] = [written(depth - 1)(r), written(gen.int(0, depth - 1)(r))(r)];
  return gen.pick<Written>([
    { text: `(${a.text} + ${b.text})`, value: (x, y) => plus(a.value(x, y), b.value(x, y)) },
    { text: `(${a.text} − ${b.text})`, value: (x, y) => plus(a.value(x, y), negative(b.value(x, y))) },
    { text: `(${a.text})(${b.text})`, value: (x, y) => times(a.value(x, y), b.value(x, y)) },
    { text: `(${a.text})²`, value: (x, y) => raised(a.value(x, y), 2) },
    { text: `(-(${a.text})^3)`, value: (x, y) => negative(raised(a.value(x, y), 3)) },
    { text: `|${a.text}|`, value: (x, y) => (compare(a.value(x, y), zero) < 0 ? negative(a.value(x, y)) : a.value(x, y)) },
    { text: `max(${a.text}, ${b.text})`, value: (x, y) => (compare(a.value(x, y), b.value(x, y)) < 0 ? b : a).value(x, y) },
  ])(r);
};

const signOf = (value: Fraction) => (compare(value, zero) < 0 ? BELOW : compare(value, zero) > 0 ? ABOVE : AT);
const points = gen.record({ a: gen.int(-12, 12), b: gen.int(-12, 12), c: gen.int(1, 6) });

/** Whether a condition holds at a point, by fractions alone. */
function holds(condition: Condition, x: Fraction, y: Fraction): boolean {
  if (condition.kind !== 'term') return condition.kind === 'and' ? condition.parts.every((part) => holds(part, x, y)) : condition.parts.some((part) => holds(part, x, y));
  const value = createTerms().at(condition.term, x, y);
  return isNumber(value) && !!(signOf(value.value) & condition.signs);
}

test('a text comes to what arithmetic says, at every point', () => {
  forAll(gen.record({ left: written(3), right: written(1), at: points }), ({ left, right, at: { a, b, c } }) => {
    const { condition, terms } = parse(`${left.text} < ${right.text}`, true);
    assert.ok(condition.kind === 'term' && condition.signs === BELOW);
    const [x, y] = [fraction(BigInt(a), BigInt(c)), fraction(BigInt(b), 4n)];
    const found = terms.at(condition.term, x, y);
    assert.ok(isNumber(found), left.text);
    assert.equal(compare(found.value, plus(left.value(x, y), negative(right.value(x, y)))), 0, left.text);
    // However it is put more shortly, it holds at the same points.
    for (const [sign, holding] of [['<', BELOW], ['=', AT], ['≥', AT | ABOVE]] as const) {
      assert.equal(holds(parse(`${left.text} ${sign} ${right.text}`).condition, x, y), !!(signOf(found.value) & holding), `${left.text} ${sign} ${right.text}`);
    }
  });
});

test('an equation that is taken apart holds at the same points as before', () => {
  const factor = gen.pick(['x', 'y', '(x − y)', '(x + 2y)', '|x − 1|', '(x² − y)²', '3', '(y − 1)³']);
  forAll(gen.record({ factors: gen.array(factor, 1, 4), at: points }), ({ factors, at: { a, b, c } }) => {
    const [x, y] = [fraction(BigInt(a), BigInt(c)), fraction(BigInt(b), 4n)];
    const text = factors.join(' · ');
    const value = factors.map((one) => parse(`${one} < 0`)).map(({ condition, terms }) => terms.at(termsOf(condition)[0], x, y));
    const isZero = value.some((one) => isNumber(one, zero));
    assert.equal(holds(parse(`${text} = 0`).condition, x, y), isZero, text);
  });
});

test('how a term grows is how it changes over a very short way', () => {
  const smooth = ['x^3 − 2x y', 'x/(y^2 + 1)', 'sin(x y)', 'exp(x − y)', 'cbrt(x)/y', 'ln(x^2 + 1) y', 'atan(x − y^3)', 'cos(x)^3', 'max(x, y)', 'min(x^2, y)', '|x y − 1|', 'sqrt(x^2 + y^2)', 'tan(x/3)', 'x^y', 'sinh(x) − tanh(y)', 'asin(x/9)', 'mod(x, 9)'];
  const numeric = (text: string, x: number, y: number) => {
    const { condition, terms } = parse(`${text} < 0`);
    const [term] = termsOf(condition);
    const step: Record<string, (a: number, b: number, n: number) => number> = {
      number: (_, __, n) => n, pi: () => Math.PI, x: () => x, y: () => y, add: (a, b) => a + b, subtract: (a, b) => a - b, multiply: (a, b) => a * b, divide: (a, b) => a / b,
      power: (a, _, n) => a ** n, root: (a, _, n) => Math.sign(a) * Math.abs(a) ** (1 / n), exp: Math.exp, log: Math.log, sin: Math.sin, cos: Math.cos, atan: Math.atan, abs: Math.abs, floor: Math.floor, sign: Math.sign, side: (a) => (a < 0 ? -1 : 1), min: (a, b) => Math.min(a, b), max: (a, b) => Math.max(a, b),
    };
    const run = (of: typeof term | null): number => (of ? step[of.step](run(of.a), run(of.b), of.value ? Number(of.value.over) / Number(of.value.under) : 0) : 0);
    return { value: run(term), slopes: (['x', 'y'] as const).map((along) => run(terms.slope(term, along))) };
  };
  forAll(gen.record({ text: gen.pick(smooth), x: gen.float(0.3, 2.9), y: gen.float(0.3, 2.9) }), ({ text, x, y }) => {
    const h = 1e-5;
    const { slopes } = numeric(text, x, y);
    const change = [(numeric(text, x + h, y).value - numeric(text, x - h, y).value) / (2 * h), (numeric(text, x, y + h).value - numeric(text, x, y - h).value) / (2 * h)];
    // Right at a bend the two sides differ, and either is right.
    const bends = /max|min|\|/.test(text) && [x - y, x * x - y, x * y - 1].some((apart) => Math.abs(apart) < 1e-3);
    if (!bends) slopes.forEach((slope, i) => assert.ok(Math.abs(slope - change[i]) < 1e-4 * (1 + Math.abs(slope)), `${text}: ${slope}, not ${change[i]}`));
  });
});

test('what people write in different ways is the same', () => {
  for (const [one, other] of [['log(x) = y', 'log10(x) = y'], ['log2(8x) = y', 'ln(8x)/ln(2) = y']]) assert.deepEqual(termsOf(parse(one).condition).map((term) => print(term)), termsOf(parse(other).condition).map((term) => print(term)));
  const same: [string, string][] = [
    ['2x y = 1', '2*x*y == 1'], ['x² + y² ≤ 1', 'x^2 + y**2 <= 1'], ['r < 2', 'sqrt(x^2 + y^2) < 2'], ['|x|y > 1', 'abs(x) * y > 1'], ['e^x = y', 'exp(x) = y'],
    ['sin²(x) = y', 'sin(x)^2 = y'], ['x < 1 & y > 0', 'x < 1 and y > 0'], ['xsin(y) = 0', 'x * sin(y) = 0'], ['-x^2 = y', '0 − (x·x) = y'], ['x^y^2 = 1', 'x^(y^2) = 1'], ['√(x) = y', 'sqrt(x) = y'], ['2π = x', 'pi*2 = x'],
  ];
  /** What is asked, step by step. */
  const shape = (text: string) => {
    const of = (condition: Condition): unknown => {
      const term = (one: ReturnType<typeof termsOf>[number] | null): unknown => (one ? [one.step, one.value && String([one.value.over, one.value.under]), term(one.a), term(one.b)] : null);
      return condition.kind === 'term' ? [condition.signs, term(condition.term)] : [condition.kind, condition.parts.map(of)];
    };
    return of(parse(text).condition);
  };
  for (const [one, other] of same) assert.deepEqual(shape(one), shape(other), `${one} and ${other}`);
  assert.deepEqual(shape('0 < x < 1'), shape('0 < x and x < 1'));
  assert.deepEqual(shape('(x < 1 or y < 1) and x > y'), ['and', [['or', [shape('x < 1'), shape('y < 1')]], shape('x > y')]]);
  assert.deepEqual(shape('(x + 1) < 1'), shape('x + 1 < 1'));
});

test('an arc has a value at both of its ends, and a jump the one that is written', () => {
  const said = (text: string) => {
    const { condition, terms } = parse(text);
    return termsOf(condition).map((term) => terms.at(term, fraction(1n), fraction(-7n, 2n))).map((term) => isNumber(term) && [term.value.over, term.value.under]);
  };
  assert.deepEqual(said('floor(y) = 0'), [[-4n, 1n]]);
  assert.deepEqual(said('ceil(y) = 0'), [[3n, 1n]]); // Zero less this is what is asked about.
  assert.deepEqual(said('mod(y, 2) < 0'), [[1n, 2n]]);
  for (const text of ['asin(y) = 2', 'acos(y) = 2']) {
    const { condition, terms } = parse(text);
    for (const end of [-1n, 1n]) assert.ok(terms.at(termsOf(condition)[0], zero, fraction(end)).total, text);
  }
  assert.deepEqual(said('sqrt(y + 15/4) = cbrt(-x/8)'), [[1n, 1n]]);
});

test('what cannot be read is answered with the place and a way out', () => {
  const wrong: [text: string, at: string, message: RegExp][] = [
    ['', '', /^Write an equation/], ['x + y', '', /compared with/], ['x = q', 'q', /means nothing here/], ['sin x = y', 'sin', /in brackets: sin\(x\)/], ['(x + 1 = y', '', /“\)” is missing at the end/],
    ['x = 1)', ')', /Nothing was left open/], ['max(x) = 1', ')', /“,” should stand/], ['x = * 2', '*', /something is missing/], ['x = 1 and', '', /missing at the end/], ['(x < 1 or y <) and x = 2', ')', /something is missing/],
    ['x^2000 = y', '^', /goes up to 1000/], ['x = 😀', '😀', /“😀” means nothing/], [`${'('.repeat(5000)}x = 1`, '(', /nested too deep/], ['x 5 y', '', /compared with/],
    ['y = 1.5e5 x', '1.5e5', /Write 1\.5·10\^5, or 1\.5·e·5\./], ['y = 2e-3', '2e-3', /Write 2·10\^-3, or 2·e - 3\./], ['0^y = x', '^', /above zero/], ['(-2)^x = y', '^', /above zero/], ['max|x| = 1', 'max', /in brackets/],
    ['y = 1.2.3', '1.2.3', /more than one point/], ['y = 1..2', '1..2', /more than one point/], ['x = y xor y = 1', 'xor', /“xor” means nothing here/],
    ['sin⁻²(x) = y', 'sin', /behind the bracket: sin\(x\)\^-2/], ['ln^-1(x) = y', 'ln', /Only sin⁻¹, cos⁻¹ and tan⁻¹/],
  ];
  for (const [text, at, message] of wrong) {
    assert.throws(() => parse(text), (error: unknown) => {
      assert.ok(error instanceof FormulaError);
      assert.match(error.message, message);
      assert.equal(text.slice(error.at, error.end), at, error.message);
      return true;
    });
  }
});

test('the numbers of a formula keep their value among the terms of a single point', () => {
  // At x = −2 the right side has no value, whatever places its terms are given.
  for (const text of ['((0.7)^(x/2 + x))^2 = ((x)^(x/2 + x))^2', '(0.7^x)^2 = (x^x)^2', '3^x + 2 = x^x + 2']) {
    const [term] = termsOf(parse(text).condition);
    assert.ok(!isNumber(createTerms().at(term, fraction(-2n), zero)), text);
  }
});

test('two conditions are joined with or without a space behind the word', () => {
  for (const text of ['x = 1 or y = 2', 'x = 1or y = 2', 'x = 1 ory = 2', '(x = 1)or(y = 2)']) assert.equal(parse(text).condition.kind, 'or', text);
});

test('the inverse of a function is no power of it', () => {
  const spelt = (text: string) => termsOf(parse(text).condition).map((term) => JSON.stringify(term, (_, value: unknown) => (typeof value === 'bigint' ? String(value) : value)));
  for (const [high, name] of [['sin⁻¹(x)', 'asin(x)'], ['cos^-1(x)', 'acos(x)'], ['tan⁻¹(x y)', 'atan(x y)'], ['sin⁻¹(x)²', 'asin(x)^2']]) assert.deepEqual(spelt(`${high} = y`), spelt(`${name} = y`), high);
});

test('a formula is told how it is read where that is not plain to see', () => {
  const told = (text: string) => parse(text).remarks.length;
  assert.deepEqual(['x^y = 2', '(x + 1)^(1/x) = y', 'x^2 = y^(1/3)', 'e^x = y', '2^x = y', 'y = 2e x'].map(told), [1, 1, 0, 0, 0, 0]);
});

test('what can be said more shortly is, where it has a value at the same places', () => {
  const same = (one: string, other: string) => {
    const values = [one, other].map((text) => {
      const { condition, terms } = parse(`${text} < 0`);
      return [-2n, 0n, 3n].map((n) => terms.at(termsOf(condition)[0], fraction(n), two)).map((term) => (isNumber(term) ? `${term.value.over}/${term.value.under}` : 'none'));
    });
    assert.deepEqual(values[0], values[1], one);
    return values[0];
  };
  assert.deepEqual(same('x/|x|', '|x|/x'), ['-1/1', 'none', '1/1']);
  assert.deepEqual(same('sqrt(x^2)', '|x|'), ['2/1', '0/1', '3/1']);
  assert.deepEqual(same('cbrt(x^3)', 'x'), ['-2/1', '0/1', '3/1']);
});

test('no formula breaks the page, however its powers and logarithms are nested', () => {
  const nested = (depth: number): Gen<string> => (r) => {
    if (!depth) return gen.pick(['x', 'y', '2', '1/x', '-y', '0', 'π'])(r);
    const [a, b] = [nested(depth - 1)(r), nested(gen.int(0, depth - 1)(r))(r)];
    return gen.pick([`e^(${a})`, `ln(${a})`, `ln((${b}) e^(${a}))`, `(${a})/(${b})`, `(${a})^(${b})`, `sqrt(${a})`, `|${a}|`, `(${a}) (${b})`, `(${a}) − (${b})`, `log(${a})`, `asin(${a})`, `(${a})^-3`])(r);
  };
  assert.doesNotThrow(() => parse('ln(2 e^(1/x)) = y'));
  forAll(nested(3), (text) => {
    try {
      parse(`${text} = y`);
    } catch (error) {
      assert.ok(error instanceof FormulaError, `${text}: ${error}`);
    }
  });
});

test('no number grows longer than a page can hold, however few letters ask for it', () => {
  const sizes = (of: Term | null): number => (of ? Math.max(of.value ? lengthOf(of.value.over) + lengthOf(of.value.under) : 0, sizes(of.a), sizes(of.b)) : 0);
  for (const text of ['(2^1000)^1000 = x', '(9^1000)^100 = x', '(0.1^1000)^1000 = x', '((x + 2^999)^900)^3 = y', '(√2^1000)^1000 = x', '((1/3 + x)^3)^300 = 2', 'ln((3^1000)^1000) = y']) {
    for (const isPlain of [true, false]) for (const term of termsOf(parse(text, isPlain).condition)) assert.ok(sizes(term) < 20_000, text);
    assert.equal(findingOf(text).kind, 'none', text);
  }
  assert.ok(isWithin(fraction(-1n), 1e9) && isWithin(fraction(1n, 2n), -4000) && !isWithin(fraction(2n), 5000));
  // And whatever is short enough is still worked out.
  assert.equal(raised(fraction(2n), 1000).over, parse('2^1000 = x', true).terms.power(createTerms().number(fraction(2n)), 1000).value!.over);
});

test('nothing is simplified that would change where a term has a value', () => {
  const terms = createTerms();
  const pole = terms.divide(terms.one, terms.x);
  assert.notEqual(terms.multiply(terms.zero, pole), terms.zero);
  assert.notEqual(terms.subtract(pole, pole), terms.zero);
  assert.equal(terms.subtract(terms.x, terms.x), terms.zero);
  assert.equal(terms.at(terms.subtract(pole, pole), two, two), terms.zero);
  assert.ok(!isNumber(terms.at(pole, zero, two)));
  assert.equal(compare((terms.at(pole, two, two).value!), over(fraction(1n), two)), 0);
});
