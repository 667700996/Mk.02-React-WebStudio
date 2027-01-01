/** Squares that are hidden in a sum are found, at random and by name, and what only looks like one is left alone. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ABOVE, AT, BELOW, parse, termsOf } from '../../src/exact/formula/parse.ts';
import { print } from '../../src/exact/formula/print.ts';
import { squareIn } from '../../src/exact/formula/squares.ts';
import { isNumber } from '../../src/exact/formula/terms.ts';
import { compare, fraction, times } from '../../src/exact/numbers/fraction.ts';
import { forAll, gen } from '../support/property.ts';

/** The left side of an equation with nought, as it is written. */
function read(text: string) {
  const { condition, terms } = parse(`${text} = 0`, true);
  return { term: termsOf(condition)[0], terms };
}
function rootIn(text: string): string | null {
  const { term, terms } = read(text);
  const found = squareIn(term, terms);
  return found && `${found.isAbove ? '' : '-'}${print(found.root)}`;
}

test('the root of a sum that people know as a square is found', () => {
  assert.equal(rootIn('x^2 + 2x + 1'), 'x + 1');
  assert.equal(rootIn('x^2 + y^2 − 2x y'), 'x − y');
  assert.equal(rootIn('6y − y^2 − 9'), '-y − 3');
  assert.equal(rootIn('4x^4 − 4x^2 y + y^2'), 'x² − 0.5y');
  assert.equal(rootIn('x(x + 2(y + 1)) + (y + 1)^2'), 'x + y + 1');
});

test('what is no square is not taken for one', () => {
  for (const text of ['x^2 + 1', 'x^2 − 1', 'x^2 + 2x + 2', 'x^2 + x y + y^2', 'x^3 + 2x^2 + x', 'x^2 y + 2x y + y', 'x y^2 + 2x y + x', 'x^4 + x^2 + 1', 'sin(x)^2 + 2 sin(x) + 1', 'x^2 + y^2', '(x + y)^2 + x', 'x − x', '1/x^2 + 2/x + 1']) assert.equal(rootIn(text), null, text);
});

/** How many powers are left when equal ones are added up. */
function powersLeft(parts: readonly { factor: number; x: number; y: number }[]): number {
  const sums = new Map<string, number>();
  for (const { factor, x, y } of parts) sums.set(`${x},${y}`, (sums.get(`${x},${y}`) ?? 0) + factor);
  return [...sums.values()].filter(Boolean).length;
}

test('any sum times itself has it as its root, or the same with the other sign', () => {
  const part = gen.record({ factor: gen.int(-6, 6), x: gen.int(0, 3), y: gen.int(0, 3) });
  const point = gen.record({ x: gen.int(-9, 9), y: gen.int(-9, 9) });
  forAll(gen.record({ parts: gen.array(part, 1, 5), by: gen.int(1, 5), isBelow: gen.pick([false, true]), at: point }), ({ parts, by, isBelow, at }) => {
    const written = parts.map(({ factor, x, y }) => `(${factor}) x^${x} y^${y}`);
    // Multiplied out, so that nothing of the square is left to be seen.
    const text = written.flatMap((one) => written.map((other) => `${isBelow ? -by : by} · ${one} · ${other}`)).join(' + ');
    const { term, terms } = read(text);
    const found = squareIn(term, terms);
    const [x, y] = [fraction(BigInt(at.x)), fraction(BigInt(at.y))];
    const value = terms.at(term, x, y);
    assert.ok(isNumber(value));
    // A single power, or nothing at all, is plain enough without this.
    if (!found) return assert.ok(powersLeft(parts) < 2, text);
    assert.equal(found.isAbove, !isBelow);
    const root = terms.at(found.root, x, y);
    assert.ok(isNumber(root));
    assert.equal(value.value.over === 0n, root.value.over === 0n);
    // The two differ by the same factor everywhere, so it is enough that they agree in it at one more place.
    const [there, rootThere] = [terms.at(term, fraction(11n), fraction(13n)), terms.at(found.root, fraction(11n), fraction(13n))];
    assert.ok(isNumber(there) && isNumber(rootThere));
    assert.equal(compare(times(value.value, times(rootThere.value, rootThere.value)), times(there.value, times(root.value, root.value))), 0, text);
  });
});

test('a comparison with a hidden square asks about its root', () => {
  const asked = (text: string) => {
    const { condition } = parse(text);
    return condition.kind === 'term' ? `${print(condition.term)} ${condition.signs}` : condition.kind;
  };
  assert.equal(asked('x^2 + y^2 = 2x y'), `x − y ${AT}`);
  assert.equal(asked('x^2 + y^2 ≥ 2x y'), `x − y ${BELOW | AT | ABOVE}`);
  assert.equal(asked('x^2 + y^2 > 2x y'), `x − y ${BELOW | ABOVE}`);
  assert.equal(asked('x^2 + y^2 < 2x y'), 'x − y 0');
  assert.equal(asked('2x y ≥ x^2 + y^2'), `x − y ${AT}`);
});
