/**
 * # A small language for numbers
 *
 * Functions that take whole numbers and give one back. Everything a processor does with such numbers is here and nothing else: they have
 * 32 or 64 bits, with a sign or without, and whatever does not fit is cut off. So two functions can be compared for every input there is,
 * and “the same” has one meaning only.
 *
 * A name that is given with `let` keeps its value, and one given with `var` can change. `check` ends everything if it does not hold, and
 * so do `stop` and a division by zero. `leave` goes to the end of the `block` with that name. People seldom need that, and the optimiser does when
 * it writes down what it has made.
 */

import { createCutter, type Span } from '../../ground/text/reading.ts';

export const tokensOf = createCutter(
  new Set(['fn', 'let', 'var', 'if', 'else', 'while', 'for', 'in', 'return', 'break', 'continue', 'block', 'leave', 'check', 'stop', 'true', 'false', 'and', 'or', 'not']),
  ['<<=', '>>=', '<<', '>>', '<=', '>=', '==', '!=', '->', '=>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '..', ...'-+*/%&|^~<>=(){},;:'],
);

export const NUMBERS = ['i32', 'u32', 'i64', 'u64'] as const;
export type NumberType = (typeof NUMBERS)[number];
export type Type = NumberType | 'bool';

export const widthOf = (type: Type) => (type === 'bool' ? 1 : type.endsWith('64') ? 64 : 32);
export const isSigned = (type: Type) => type.startsWith('i');

/** Those that make a number of two, and those that say whether something is so. */
export const ARITHMETIC = ['|', '^', '&', '<<', '>>', '+', '-', '*', '/', '%'] as const;
export const COMPARISONS = ['==', '!=', '<', '<=', '>', '>='] as const;
export type Operator = (typeof ARITHMETIC)[number] | (typeof COMPARISONS)[number] | 'and' | 'or';

export type Expression = Span & (
  | { kind: 'number'; value: bigint }
  | { kind: 'truth'; value: boolean }
  | { kind: 'name'; name: string }
  | { kind: 'minus' | 'flip' | 'not'; of: Expression }
  | { kind: 'binary'; operator: Operator; left: Expression; right: Expression }
  | { kind: 'if'; condition: Expression; yes: Expression; no: Expression }
  /** Another function of the text, one that is built in, or a type that the number is turned into. */
  | { kind: 'call'; name: string; inputs: Expression[] }
);

export type Statement = Span & (
  | { kind: 'let'; name: string; type: Type | null; value: Expression; canChange: boolean }
  | { kind: 'set'; name: string; value: Expression }
  | { kind: 'if'; condition: Expression; yes: Statement[]; no: Statement[] }
  | { kind: 'while'; condition: Expression; body: Statement[] }
  /** From the first number up to the second, which is left out. Both are worked out once. */
  | { kind: 'for'; name: string; from: Expression; to: Expression; body: Statement[] }
  | { kind: 'return'; value: Expression }
  | { kind: 'check'; condition: Expression }
  | { kind: 'break' | 'continue' | 'stop' }
  | { kind: 'block'; name: string; body: Statement[] }
  | { kind: 'leave'; name: string }
);

export type Input = Span & { name: string; type: Type };
export type Routine = Span & { name: string; inputs: Input[]; result: Type; body: Statement[] };

/** A change to the optimiser's book: what it looks for, what it puts there instead, and when it may. */
export type Rule = Span & { from: Expression; to: Expression; when: Expression | null };
