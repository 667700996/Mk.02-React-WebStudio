/**
 * # The book
 *
 * What the optimiser knows about arithmetic, all of it. Each rule stands beside the types for which it is right, and nobody had to think
 * about those: they are what is left after every rule was tried for every type. Names in capitals are numbers that are known.
 */

import type { NumberType } from '../language/syntax.ts';
import { toolFor, type Tool } from './apply.ts';
import { readRule } from './rule.ts';

const ALL: readonly NumberType[] = ['i32', 'u32', 'i64', 'u64'];
const PLAIN: readonly NumberType[] = ['u32', 'u64'];

/** A number that is a power of two has one bit, so that nothing is left when the lowest one is taken away. */
const IS_POWER = 'if C & (C - 1) == 0 and C != 0';
/** All bits of `~0` are ones, so this is how many there are. */
const IS_SHORT = 'if A < popcount(~(A - A)) and B < popcount(~(A - A)) and A + B < popcount(~(A - A)) and not (A < 0) and not (B < 0)';

export const BOOK: readonly { text: string; types: readonly NumberType[] }[] = [
  // Nothing happens.
  ...['x + 0 => x', 'x - 0 => x', 'x * 1 => x', 'x / 1 => x', 'x | 0 => x', 'x ^ 0 => x', 'x & ~0 => x', 'x << 0 => x', 'x >> 0 => x'],
  // The answer does not depend on it.
  ...['x * 0 => 0', 'x & 0 => 0', 'x | ~0 => ~0', 'x % 1 => 0', 'x - x => 0', 'x ^ x => 0', 'x & x => x', 'x | x => x'],
  // There and back again.
  ...['~~x => x', '(x ^ y) ^ y => x', '(x + y) - y => x', '(x - y) + y => x', '(x + y) - (x + z) => y - z', '0 - (x - y) => y - x', 'x + (0 - y) => x - y', 'x - (0 - y) => x + y'],
  // Two numbers that are known make one.
  ...['x - A => x + (0 - A)', '(x + A) + B => x + (A + B)', '(x * A) * B => x * (A * B)', '(x & A) & B => x & (A & B)', '(x | A) | B => x | (A | B)', '(x ^ A) ^ B => x ^ (A ^ B)'],
  ...[`(x << A) << B => x << (A + B) ${IS_SHORT}`, `(x >> A) >> B => x >> (A + B) ${IS_SHORT}`],
  // What two have in common is done once.
  ...['x + x => x << 1', 'x * A + x => x * (A + 1)', 'x * A + x * B => x * (A + B)', 'x * y + x * z => x * (y + z)', '(x & y) | (x & z) => x & (y | z)'],
  // Powers of two are places.
  ...[`x * C => x << ctz(C) ${IS_POWER}`],
  // Comparing.
  ...['x == x => true', 'x < x => false', 'x + A == B => x == B - A', 'x ^ A == B => x == A ^ B', 'x - y == 0 => x == y', 'x ^ y == 0 => x == y'],
  // Choosing.
  ...['if true { x } else { y } => x', 'if false { x } else { y } => y', 'if c { x } else { x } => x', 'if not c { x } else { y } => if c { y } else { x }', 'if x == y { x } else { y } => y'],
  ...['if c { true } else { d } => c or d', 'if c { d } else { false } => c and d', 'if c { false } else { true } => not c'],
  ...['not not c => c', 'c and true => c', 'c and false => false', 'c or false => c', 'c or true => true', 'c and c => c', 'c or c => c', 'c and not c => false', 'c or not c => true'],
].map((text) => ({ text, types: ALL })).concat([
  `x / C => x >> ctz(C) ${IS_POWER}`, `x % C => x & (C - 1) ${IS_POWER}`, 'x < 0 => false', 'x < 1 => x == 0',
].map((text) => ({ text, types: PLAIN })));

let tools: Tool[] | null = null;
/** All of them, ready to be used. */
export const bookTools = (): readonly Tool[] => (tools ??= BOOK.map(({ text, types }) => toolFor(readRule(text), types)));
