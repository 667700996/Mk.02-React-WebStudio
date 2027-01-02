/**
 * # What an expression comes to
 *
 * A number that is known while the chip is built, or a row of wires. The two meet all the time, as in `n + 1`. A number is as wide as it
 * has to be there, while a row of wires has a width that is never changed in silence.
 */

import { constantWord, type Word } from '../../decide/sat/words.ts';
import { many } from '../../ground/plural.ts';
import { TextError, type Span } from '../../ground/text/reading.ts';
import { HIGH, LOW, type Wire } from '../logic/circuit.ts';
import { type Expression } from './syntax.ts';

/** A number known by now, a row of wires, or the outputs of a chip. */
export type Value = { kind: 'number'; value: bigint } | { kind: 'wires'; bits: Word } | { kind: 'outputs'; of: string; named: Map<string, Word> };
export type Bits = (Wire | undefined)[];

/** A number that is longer than this was never meant. */
const LARGEST = 1n << 65_536n;
/** The most bits in a row, places in a memory and rounds of a loop. */
export const WIDEST = 4096;

export const wide = (bits: Word): Value => ({ kind: 'wires', bits });
export const number = (value: bigint | boolean): Value => ({ kind: 'number', value: BigInt(value) });
/** Rows put side by side, if that does not come to too many bits. */
export function joined(width: number, make: () => Word, span: Span): Value {
  if (width > WIDEST) throw new TextError(`This would be a row of ${many(width, 'bit')}, and ${WIDEST} is the most there can be.`, span);
  return wide(make());
}
export const flag = (wire: Wire): Value => wide([wire]);
export const log2 = (n: bigint) => BigInt(n <= 1n ? 0 : (n - 1n).toString(2).length);
export const spelled = (expression: Expression) => (expression.kind === 'name' ? expression.name : 'this');

export function wiresOf(value: Value, span: Span): Word {
  if (value.kind === 'wires') return value.bits;
  if (value.kind === 'number') throw new TextError(`How many bits is ${value.value} here? Say wide(${value.value}, …).`, span);
  throw new TextError(`${value.of} has several outputs. Say which one: ${[...value.named.keys()].map((name) => `.${name}`).join(', ')}.`, span);
}

export function fits(value: bigint, width: number, span: Span) {
  if (value >= 1n << BigInt(width) || value < -(1n << BigInt(width - 1))) throw new TextError(`${value} does not fit into ${many(width, 'bit')}.`, span);
}

/** A value as so many wires. A number takes whatever width is asked for, a row of wires has to have it. */
export function bitsOf(value: Value, width: number, span: Span): Word {
  if (value.kind === 'number') {
    fits(value.value, width, span);
    return constantWord(BigInt.asUintN(width, value.value), width);
  }
  const bits = wiresOf(value, span);
  if (bits.length !== width) throw new TextError(`${many(width, 'bit')} are needed here, and this has ${bits.length}.`, span);
  return bits;
}

export function oneBit(value: Value, span: Span): Wire {
  if (value.kind === 'number' && (value.value === 0n || value.value === 1n)) return value.value ? HIGH : LOW;
  const bits = wiresOf(value, span);
  if (bits.length !== 1) throw new TextError(`Yes or no is asked here, and this has ${bits.length} bits. Say any(…), all(…) or compare it with something.`, span);
  return bits[0];
}

/** Two values of one width. A number next to wires takes theirs, and two numbers the one that is wanted. */
export function alike(a: Value, b: Value, span: Span, width?: number): [Word, Word] {
  if (a.kind === 'number' && b.kind === 'number' && width) return [bitsOf(a, width, span), bitsOf(b, width, span)];
  if (a.kind === 'number' && b.kind === 'number') throw new TextError('It is not known how wide these numbers are. Say wide(…, …) for one of them.', span);
  if (a.kind === 'number') return [bitsOf(a, wiresOf(b, span).length, span), wiresOf(b, span)];
  const left = wiresOf(a, span);
  if (b.kind === 'number') return [left, bitsOf(b, left.length, span)];
  const right = wiresOf(b, span);
  if (left.length !== right.length) throw new TextError(`One side has ${many(left.length, 'bit')} and the other ${right.length}. wide(…, …) makes the shorter one longer.`, span);
  return [left, right];
}

export function part(from: bigint, to: bigint, whole: number, span: Span): [low: number, width: number] {
  if (from < 0n || to < from || to >= BigInt(whole)) throw new TextError(`There are ${many(whole, 'bit')}, from 0 to ${whole - 1}, and the higher one is written first.`, span);
  return [Number(from), Number(to - from) + 1];
}

export function complete(bits: Bits, name: string, span: Span): Word {
  const missing = bits.indexOf(undefined);
  if (missing >= 0) throw new TextError(`${name}${bits.length > 1 ? `[${missing}]` : ''} is not given a value${bits.every((bit) => bit === undefined) ? '' : ', though other bits are'}.`, span);
  return bits as Word;
}

function bounded(value: bigint, span: Span): bigint {
  if (value > LARGEST || value < -LARGEST) throw new TextError('This number has more than 65,536 bits.', span);
  return value;
}

export function calculate(operator: Extract<Expression, { kind: 'binary' }>['operator'], a: bigint, b: bigint, span: Span): Value {
  if ((operator === '/' || operator === '%') && b === 0n) throw new TextError('Nothing can be divided by zero.', span);
  if (['<<', '>>', '>>>'].includes(operator) && (b < 0n || b > BigInt(WIDEST))) {
    throw new TextError(`Bits can be moved by 0 to ${WIDEST} places.`, span);
  }
  switch (operator) {
    case 'and': return number(a !== 0n && b !== 0n);
    case 'or': return number(a !== 0n || b !== 0n);
    case 'implies': return number(a === 0n || b !== 0n);
    case '+': return number(a + b);
    case '-': return number(a - b);
    case '*': return number(bounded(a * b, span));
    case '/': return number(a / b);
    case '%': return number(a % b);
    case '&': return number(a & b);
    case '|': return number(a | b);
    case '^': return number(a ^ b);
    case '<<': return number(bounded(a << b, span));
    case '>>':
    case '>>>': return number(a >> b);
    case '==': return number(a === b);
    case '!=': return number(a !== b);
    case '<': return number(a < b);
    case '<=': return number(a <= b);
    case '>': return number(a > b);
    case '>=': return number(a >= b);
  }
}
