/**
 * What algebra says of a formula, held against the processor: where a number comes out, the formula has to come to it at any point. And
 * formulas that are written anew by rules from a school book have to be found the same as before.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { constantOf } from '../../src/exact/formula/algebra.ts';
import { parse, termsOf } from '../../src/exact/formula/parse.ts';
import { print } from '../../src/exact/formula/print.ts';
import { taped } from '../../src/exact/plot/tape.ts';
import { createSampler } from '../../src/exact/plot/usual.ts';
import { forAll, gen, type Gen } from '../support/property.ts';

/** How much more the left side is than the right, as text, or null. */
function apart(text: string): string | null {
  const found = constantOf(termsOf(parse(text, true).condition)[0]);
  return found && `${found.over}/${found.under}`;
}

const SAME = [
  'sin(x)^2 + cos(x)^2 = 1', '(x + 1)^2 = x^2 + 2x + 1', 'sin(2x) = 2 sin(x) cos(x)', 'exp(x) exp(y) = exp(x + y)', 'sin(x + y) = sin(x) cos(y) + cos(x) sin(y)',
  'cos(x) cos(y) = (cos(x + y) + cos(x − y))/2', 'sin(3x) = 3 sin(x) − 4 sin(x)^3', 'sin(x + π) = −sin(x)', 'cos(x − π/2) = sin(x)', '1 + tan(x)^2 = 1/cos(x)^2', 'tan(2x) = 2 tan(x)/(1 − tan(x)^2)',
  'cosh(x)^2 − sinh(x)^2 = 1', 'tanh(x) = sinh(x)/cosh(x)', 'ln(x y) = ln(x) + ln(y)', 'ln(x^2) = 2 ln(|x|)', 'ln(x/y) = ln(x) − ln(y)', 'ln(8x) = 3 ln(2) + ln(x)', 'ln(exp(x) exp(y)) = x + y',
  'x^y x^3 = x^(y + 3)', '(x y)^y = x^y y^y', 'exp(2 ln(x)) = x^2', 'exp(−ln(x)) = 1/x', 'exp(ln(x + 1)) = x + 1', 'exp(ln(1 − x y)) + x y = 1', 'exp(3 ln(x − y)) = (x − y)^3', 'sqrt(x)^2 = x', 'sqrt(x^2) = |x|', 'cbrt(8 x^3) = 2x', 'sqrt(exp(x)) = exp(x/2)', '√2 √2 = 2', '|x|^2 = x^2', '|x y| = |x| |y|', '|3 − x| = |x − 3|', '|x/y| = |x|/|y|', '|exp(x)| = exp(x)',
  'min(x, y) + max(x, y) = x + y', 'max(x, y) − min(x, y) = |x − y|', 'floor(x + 3) = floor(x) + 3', 'floor(x − 5/2) = floor(x + 1/2) − 3', 'sqrt(x^2/4) = |x|/2', 'ln(2027 x) = ln(2027) + ln(x)', 'ceil(x) = −floor(−x)', 'mod(x + 2y, y) = x + 2y − y floor((x + 2y)/y)', 'atan(−x) = −atan(x)', 'acos(x) = π/2 − asin(x)',
  'x/x = 1', '(x^2 − y^2)/(x − y) = x + y', 'exp(−1/x) exp(1/x) = 1', 'sin(1/x)^2 + cos(1/x)^2 = 1', '1/(1/x + 1/y) = x y/(x + y)', 'e^(x + ln(2)) = 2 e^x', 'cos(2π) = 1', 'cos(π/2) = 0',
];
/** They look alike and differ somewhere, if only for numbers below zero. */
const APART = ['sqrt(x^2) = x', 'x^3 = |x|^3', 'exp(ln(x^2)/2) = x', 'exp(ln((x + 1)^2)/2) = x + 1', '|x + 1| ln(y) = (x + 1) ln(y)', 'sin(x) = x', 'sin(x)^2 = sin(x^2)', '(x + y)^2 = x^2 + y^2', 'floor(2x) = 2 floor(x)', 'ln(x + y) = ln(x) + ln(y)', 'tan(x + y) = tan(x) + tan(y)', 'x^y = y^x', 'atan(1/x) = π/2 − atan(x)', 'sign(x) = x/|x| + 0.1 x', 'sin(x + 3.14159) = −sin(x)', 'floor(x)/3 = floor(x/3)', 'cos(x)/x = 0', '|x| + ln(x + y) = x + ln(x + y)'];

test('what is the same by a rule from a school book is found to be the same', () => {
  for (const text of SAME) assert.equal(apart(text), '0/1', text);
  assert.equal(apart('(x + 1)^2 = x^2 + 2x − 1/2'), '3/2');
  assert.equal(apart('sinh(x)^2 = cosh(x)^2'), '-1/1');
  assert.equal(apart('2 sin(x)^2 + cos(2x) = 0'), '1/1');
});

test('what differs somewhere is not found to be the same', () => {
  for (const text of APART) assert.equal(apart(text), null, text);
  // Too long to be worked out, and so nothing is said.
  assert.equal(apart('(x + y + sin(x) + sin(y) + 1)^60 = 0'), null);
  assert.equal(apart('1/(x − x) = 1/(x − x)'), null);
});

/** A term, and the same one written anew. */
type Twice = [one: string, other: string];
const twice = (depth: number): Gen<Twice> => (r) => {
  if (!depth) return gen.pick(['x', 'y', '2', 'π', '0.5'].map((text): Twice => [text, text]))(r);
  const [[a, c], [b, d], [e, f]] = [twice(depth - 1)(r), twice(gen.int(0, depth - 1)(r))(r), twice(0)(r)];
  return gen.pick<Twice>([
    [`(${a} + ${b})`, `(${d} + ${c})`], [`(${a} − ${b})`, `(−(${d}) + ${c})`], [`(${a})(${b} + ${e})`, `((${d})(${c}) + (${f})(${c}))`], [`(${a} + ${e})^2`, `((${c})^2 + 2(${c})(${f}) + (${f})^2)`],
    [`sin(${a} + ${e})`, `(sin(${c}) cos(${f}) + sin(${f}) cos(${c}))`], [`cos(${a})`, `sin(π/2 − (${c}))`], [`cos(${a})^2`, `(1 − sin(${c})^2)`], [`exp(${a} − ${e})`, `exp(${c})/exp(${f})`],
    [`|${a} − ${e}|`, `|${f} − (${c})|`], [`max(${a}, ${e})`, `−min(−(${f}), −(${c}))`], [`atan(${a})`, `−atan(−(${c}))`], [`(${a})/(${b})`, `1/((${d})/(${c}))`], [`floor(${a})`, `(floor(${c} − 5) + 5)`],
  ])(r);
};

test('a term that is written anew by one rule after another stays the same', () => {
  let found = 0;
  let asked = 0;
  forAll(twice(2), ([one, other]) => {
    const said = apart(`${one} = ${other}`);
    asked += 1;
    // Where it has a value nowhere, or would grow too long, nothing is said. Anything but zero would be wrong.
    if (said === '0/1') found += 1;
    else assert.equal(said, null, `${one} = ${other}`);
  }, { runs: 400 });
  assert.ok(found > 0.95 * asked, `${found} of ${asked}`);
});

test('where a number comes out, the processor comes to it as well, at any point', () => {
  const pair = gen.record({ one: twice(2), other: twice(2), x: gen.float(-3, 3), y: gen.float(-3, 3) });
  forAll(pair, ({ one: [a, b], other: [c], x, y }) => {
    for (const text of [`${a} = ${c}`, `(${a}) − (${b}) + (${c})/(${c}) = 0`, `sin(${a})^2 = −cos(${b})^2`]) {
      const said = apart(text);
      // Right at a jump, where many of these lie, a rounded number falls on the wrong side.
      if (!said || text.includes('floor')) continue;
      const [value] = createSampler(taped(text, true))(x, y);
      const [over, under] = said.split('/').map(Number);
      // Too large a number has lost the digits that this is about.
      const [size] = createSampler(taped(`|${a}| + |${b}| + |${c}| = 0`, true))(x, y);
      if (Number.isFinite(value) && size < 1e4) assert.ok(Math.abs(value - over / under) < 1e-6, `${text} at ${x}, ${y}: ${value}, not ${said}`);
    }
  }, { runs: 400 });
});

test('a term is named as people know it', () => {
  const names = (text: string) => taped(text).names.join();
  assert.equal(names('y = asin(x) + 1'), 'y − (asin(x) + 1)');
  assert.equal(names('y < tan(2x)/mod(y, 3)'), 'y − tan(2x)/mod(y, 3)');
  assert.equal(names('y = x^2/4'), 'y − 0.25x²');
  assert.equal(names('y = cosh(ln(x)) tanh(-x)'), 'y − cosh(ln(x))·tanh(−x)');
});

test('a term that is printed comes to the same when it is read again', () => {
  forAll(twice(3), ([text]) => {
    const { condition, terms } = parse(`${text} = 1`, true);
    const printed = print(termsOf(condition)[0], terms.called);
    const [first, second] = [`${text} = 1`, `${printed} = 0`].map((one) => createSampler(taped(one, true))(0.7, -1.3)[0]);
    assert.ok(Object.is(first, second) || first === second || Math.abs(first - second) <= 1e-9 * Math.abs(first), `${text} printed as ${printed}`);
  });
});
