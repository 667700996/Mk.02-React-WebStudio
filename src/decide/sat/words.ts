/**
 * # Whole numbers made of wires
 *
 * Arithmetic as it is wired in a processor, on rows of literals with the lowest bit first. Since every wire is a condition that may be
 * known or not, the same row can be a constant, an input, or a number nobody knows yet.
 */

import { isPositive, not, variableOf, type Literal } from './formula.ts';
import { NO, YES, type Gates } from './gates.ts';

export type Word = readonly Literal[];
/** All that arithmetic needs, whatever its gates are made of. */
export type Logic = Pick<Gates, 'and' | 'or' | 'xor' | 'choose'>;

/** The sum of three bits: its own bit, and what is carried on. */
function addBits(logic: Logic, a: Literal, b: Literal, c: Literal): { sum: Literal; carry: Literal } {
  const half = logic.xor(a, b);
  return { sum: logic.xor(half, c), carry: logic.choose(half, c, a) };
}

export const constantWord = (value: number | bigint, width: number): Word =>
  Array.from({ length: width }, (_, i) => ((BigInt(value) >> BigInt(i)) & 1n ? YES : NO));
export const freeWord = (gates: Gates, width: number): Word => Array.from({ length: width }, () => gates.wire());

/** What a row of literals comes to under an answer. */
export const readWord = (word: Word, model: ArrayLike<number>): bigint =>
  word.reduce((sum, l, i) => sum + (Boolean(model[variableOf(l)]) === isPositive(l) ? 1n << BigInt(i) : 0n), 0n);

/** One bit longer than the longer of the two, so that nothing is lost. */
export function add(gates: Logic, a: Word, b: Word, carry: Literal = NO): Word {
  const sum: Literal[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const next = addBits(gates, a[i] ?? NO, b[i] ?? NO, carry);
    sum.push(next.sum);
    carry = next.carry;
  }
  return [...sum, carry];
}

/** Rows of partial products, added one after the other, as on paper. As wide as both together, or only the lowest `width` bits. */
export function multiply(gates: Logic, a: Word, b: Word, width = a.length + b.length): Word {
  let sum: Word = [];
  const done: Literal[] = [];
  for (const factor of b.slice(0, width)) {
    const left = width - done.length;
    const total = add(gates, sum.slice(0, left), a.slice(0, left).map((l) => gates.and(l, factor)));
    done.push(total[0]);
    sum = total.slice(1);
  }
  return [...done, ...sum].slice(0, width);
}

/** What is left and how often it goes, digit by digit from the highest, as on paper. By zero everything goes, and nothing is taken away. */
export function divide(gates: Logic, a: Word, b: Word): { quotient: Word; rest: Word } {
  const width = a.length;
  const quotient: Literal[] = [];
  // What is left is smaller than what it is divided by. So for a small number known beforehand a few bits are enough.
  const room = b.findLastIndex((l) => l !== NO) + 1 || width;
  let rest: Word = [];
  for (let i = width - 1; i >= 0; i--) {
    const next = [a[i], ...rest];
    const goes = not(less(gates, next, b));
    const taken = add(gates, next, Array.from({ length: next.length }, (_, k) => not(b[k] ?? NO)), YES);
    rest = next.map((l, k) => gates.choose(goes, taken[k], l)).slice(0, room);
    quotient.unshift(goes);
  }
  return { quotient, rest: a.map((_, i) => rest[i] ?? NO) };
}

export const equalWords = (gates: Logic, a: Word, b: Word): Literal =>
  gates.and(...Array.from({ length: Math.max(a.length, b.length) }, (_, i) => not(gates.xor(a[i] ?? NO, b[i] ?? NO))));

/** Whether `a` is the smaller. The highest bit in which they differ decides. */
export function less(gates: Logic, a: Word, b: Word): Literal {
  let smaller: Literal = NO;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const [x, y] = [a[i] ?? NO, b[i] ?? NO];
    smaller = gates.choose(gates.xor(x, y), y, smaller);
  }
  return smaller;
}
