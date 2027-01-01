/**
 * # A language for circuits
 *
 * A chip is written as what comes in, what goes out, and what is true in between. Numbers known while the chip is built and values that
 * run on wires are written alike, so one text can describe an adder for any width. What holds at every tick of the clock is said in the
 * chip itself, and has to be proven.
 *
 * This file is the shape of a text once it has been read. Every part knows where it stands, because a gate must later be able to say
 * which words it was made for.
 */

/** From one character of the text up to another. */
export type Span = { at: number; end: number };

export type Expression = Span & (
  | { kind: 'number'; value: bigint }
  | { kind: 'name'; name: string }
  /** Every bit turned round, or with `asked` the opposite of a yes or no. */
  | { kind: 'not'; of: Expression; asked: boolean }
  | { kind: 'minus'; of: Expression }
  | { kind: 'binary'; operator: Operator; left: Expression; right: Expression }
  /** One bit, or with `low` a row of them, both ends included. */
  | { kind: 'part'; of: Expression; high: Expression; low: Expression | null }
  /** Rows of bits behind each other, the highest first. */
  | { kind: 'join'; parts: Expression[] }
  | { kind: 'if'; condition: Expression; yes: Expression; no: Expression }
  | { kind: 'match'; on: Expression; cases: { patterns: Expression[]; value: Expression }[]; otherwise: Expression | null }
  /** A chip put in here, or one of the built-in functions. */
  | { kind: 'call'; name: string; sizes: Expression[]; inputs: Expression[] }
  /** One of several outputs. */
  | { kind: 'output'; of: Expression; name: string }
);

export type Operator = 'implies' | 'or' | 'and' | '|' | '^' | '&' | '==' | '!=' | '<' | '<=' | '>' | '>=' | '<<' | '>>' | '>>>' | '+' | '-' | '*' | '/' | '%';

/** What is given a value: a whole wire or register, or a part of it. */
export type Target = Span & { name: string; high: Expression | null; low: Expression | null };

export type Statement = Span & (
  | { kind: 'let'; name: string; value: Expression }
  | { kind: 'wire'; name: string; width: Expression }
  | { kind: 'reg'; name: string; width: Expression; start: Expression | null }
  | { kind: 'memory'; name: string; cells: Expression; width: Expression }
  /** `=` holds at once, `<-` from the next tick on. */
  | { kind: 'give'; target: Target; value: Expression; later: boolean }
  | { kind: 'when'; condition: Expression; yes: Statement[]; no: Statement[] }
  | { kind: 'for'; name: string; from: Expression; to: Expression; body: Statement[] }
  | { kind: 'claim'; mode: 'always' | 'never' | 'assume'; value: Expression }
);

export type Port = Span & { name: string; width: Expression };
export type Chip = Span & {
  name: string;
  /** Sizes that are chosen where the chip is used, some with a value for when they are not. */
  sizes: (Span & { name: string; usual: Expression | null })[];
  inputs: Port[];
  outputs: Port[];
  body: Statement[];
};

export type Program = { constants: Extract<Statement, { kind: 'let' }>[]; chips: Chip[] };

export class CircuitError extends Error {
  readonly at: number;
  readonly end: number;
  constructor(message: string, { at, end }: Span) {
    super(message);
    this.at = at;
    this.end = end;
  }
}

/** The only way to find out how deep one can go here is to go too far. `place` says where that was. */
export function orTooDeep<T>(work: () => T, place: () => Span): T {
  try {
    return work();
  } catch (error) {
    if (error instanceof RangeError) throw new CircuitError('This is nested too deep to be read.', place());
    throw error;
  }
}
