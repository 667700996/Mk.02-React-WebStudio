/**
 * # What each operation does
 *
 * Every operation has an answer for every input, so that none of them can go wrong by being moved to where it was not before. What a
 * program must not do, such as dividing by zero, is a decision beside the operation and not a part of it. Numbers are kept as what their
 * bits say without a sign.
 */

import { isSigned, widthOf, type Type } from '../language/syntax.ts';

/** From two numbers of one width, another of that width. Those with an `s` in front take the highest bit for a sign. */
export const SUMS = ['add', 'sub', 'mul', 'and', 'or', 'xor', 'shl', 'shr', 'sshr', 'div', 'sdiv', 'mod', 'smod'] as const;
/** From two numbers of one width, a yes or no. */
export const TESTS = ['eq', 'less', 'sless'] as const;
/** How many zeros there are above and below all ones, and how many ones. */
export const COUNTS = ['above', 'below', 'ones'] as const;
/** Made longer with zeros or with copies of the sign, and cut to the lowest bits. */
export const TURNS = ['wide', 'swide', 'low'] as const;
export type Operation = (typeof SUMS)[number] | (typeof TESTS)[number] | (typeof COUNTS)[number] | (typeof TURNS)[number] | 'not' | 'choose';

const cut = (value: bigint, width: number) => BigInt.asUintN(width, value);
const signed = (value: bigint, width: number) => BigInt.asIntN(width, value);
const yes = (is: boolean) => (is ? 1n : 0n);

/** How many bits there are from the highest one that is set down to the lowest. */
const lengthOf = (value: bigint) => (value ? value.toString(2).length : 0);

/** The result has `width` bits, and what goes in has `from`. */
export function operate(op: Operation, width: number, [a, b, c]: readonly bigint[], from = width): bigint {
  switch (op) {
    case 'add': return cut(a + b, width);
    case 'sub': return cut(a - b, width);
    case 'mul': return cut(a * b, width);
    case 'and': return a & b;
    case 'or': return a | b;
    case 'xor': return a ^ b;
    // Of the distance only as many bits count as are needed to name every place.
    case 'shl': return cut(a << (b % BigInt(width)), width);
    case 'shr': return a >> (b % BigInt(width));
    case 'sshr': return cut(signed(a, width) >> (b % BigInt(width)), width);
    case 'div': return b ? a / b : cut(-1n, width);
    case 'mod': return b ? a % b : a;
    case 'sdiv': return b ? cut(signed(a, width) / signed(b, width), width) : cut(-1n, width);
    case 'smod': return b ? cut(signed(a, width) % signed(b, width), width) : a;
    case 'eq': return yes(a === b);
    case 'less': return yes(a < b);
    case 'sless': return yes(signed(a, from) < signed(b, from));
    case 'above': return BigInt(from - lengthOf(a));
    case 'below': return BigInt(a ? lengthOf(a & -a) - 1 : from);
    case 'ones': return BigInt(a.toString(2).replaceAll('0', '').length);
    case 'wide':
    case 'low': return cut(a, width);
    case 'swide': return cut(signed(a, from), width);
    case 'not': return a ^ 1n;
    case 'choose': return a ? b : c;
  }
}

/** How a number of this type is read. */
export const readAs = (value: bigint, type: Type): bigint => (isSigned(type) ? signed(value, widthOf(type)) : value);
/** A number as the bits of this type. */
export const bitsOf = (value: bigint, type: Type): bigint => cut(value, widthOf(type));
