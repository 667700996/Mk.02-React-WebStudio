/**
 * # A function at work
 *
 * The machine does not walk over the tree of a program. Before a function runs for the first time it is written out as a row of small
 * steps, each a number for what to do and a number for what to do it with. Whatever a step needs it takes from the top of a stack, and
 * there it puts what comes out.
 *
 * So the whole state of a running function is a place in that row, a stack and its variables. While it runs it stands on top of the one
 * that called it, and it can be put aside in the middle and taken up again later. Generators and everything that waits are made of that.
 */

import type { Span } from '../language/syntax.ts';
import type { Accessor, Cell, Context, Func, Key, List, Native, NativeBody, Obj, Shape, Value } from './values.ts';

/** A place in the program where a property is asked for, and what was found there last: whoever comes with the same shape need not look. */
export type Site = { key: Key; shape: Shape | null; place: number; holder: Obj | null; holderShape: Shape | null };

/** Where a new function finds a variable of the functions around it: among those of the one that makes it, or among what that one got. */
export type Capture = { isOwn: boolean; at: number };

export type FunctionCode = {
  name: string;
  /** How many parameters come before the first that may be missing. */
  length: number;
  /** Pairs of a step and its number. */
  words: Int32Array;
  /** For every pair, where the part of the text begins and ends that it stands for. */
  places: Int32Array;
  constants: Value[];
  sites: Site[];
  codes: FunctionCode[];
  captures: Capture[];
  /** How many variables it has. */
  slots: number;
  isArrow: boolean;
  isAsync: boolean;
  isGenerator: boolean;
  /** Whether it can stand behind `new`, and if it is a class, of which kind. */
  makes: boolean;
  isClass: boolean;
  isDerived: boolean;
  file: SourceFile;
  span: Span;
};
/** `spans`: the expressions whose values are noted, if the code was written to be watched. */
export type SourceFile = { path: string; source: string; spans: Span[] };

/** The objects that stand behind those of each kind. Every kind of built-in object has its own. */
export type Realm = { object: Obj; function: Obj; list: Obj; iterator: Obj; generator: Obj; asyncGenerator: Obj; promise: Obj; [kind: string]: Obj };

export type ErrorKind = 'Error' | 'TypeError' | 'RangeError' | 'ReferenceError' | 'SyntaxError' | 'EvalError' | 'URIError';

/** How many arguments a built-in function speaks of, and what it does. */
export type Method = readonly [length: number, run: NativeBody];
/** The same for a name such as `toString`, for which TypeScript expects what every object has under it. */
export const method = (...both: Method): Method => both;

/** What is still to be done when everything that runs now has come to its end. */
export type Jobs = {
  /** On a clock that jumps from one thing to the next, in ms. */
  readonly now: number;
  add(job: () => void): undefined;
  later(pause: number, run: () => void): number;
  callOff(number: number): undefined;
  run(): void;
};

/** What steps and built-in functions may ask of the machine that they work in. */
export interface Machine {
  readonly realm: Realm;
  readonly globals: Obj;
  readonly jobs: Jobs;
  top: Frame | null;
  /** What the last entry came to. */
  result: Value;
  /** How many steps are left. */
  steps: number;
  calls: number;
  /** Is told of every value of every expression, if the code was written to be watched. */
  watcher: ((frame: Frame, place: number, value: Value) => void) | null;

  object(): Obj;
  list(items?: Value[]): List;
  native(name: string, length: number, run: NativeBody, isClass?: boolean): Native;
  accessor(get?: Obj, set?: Obj): Accessor;
  equip(target: Obj, methods: Record<string, Method>): void;
  offer(name: string, length: number, behind: Obj, run: NativeBody, own?: Record<string, Method>): Native;
  kindOf(value: Value): Obj;
  wrap(value: Exclude<Value, Obj | null | undefined>): Obj;
  objectOf(value: Value): Obj;
  pattern(source: string, flags: string): Obj;

  error(kind: ErrorKind, message: string): Obj;
  throw(value: Value): never;
  fail(kind: ErrorKind, message: string): never;
  borrow<Result>(run: () => Result): Result;
  describe(value: Value): string;
  trace(): { name: string; path: string; at: number }[];

  call(turn: Value, self: Value, args: Value[]): Value;
  construct(maker: Value, args: Value[], target?: Obj): Obj;
  start(from: Frame, turn: Value, self: Value, args: Value[]): void;
  startNew(from: Frame, maker: Value, args: Value[]): void;
  pause(frame: Frame, why: Pause, value: Value): void;
  resume(frame: Frame, wake: Wake | null, value: Value): Value;
  close(frame: Frame, code: FunctionCode): Func;
  giveFields(made: Obj, maker: Func): void;
  lineOf(target: Obj | undefined, usual: Obj): Obj;

  /** Fetches a module while the program runs. `from`: the one that asks. */
  bring(name: Value, from: string): Obj;
  /** Runs a text as a module of its own, and gives out what that hands on as `default`. */
  evaluate(text: string): Value;
  isMadeBy(value: Value, maker: Obj): boolean;
  isPlainList(list: List): boolean;
  copyInto(target: Obj, source: Value, except: readonly Key[]): void;
  each(source: Value, visit: (value: Value) => void): void;
}

/** `n` is the number that stands behind the step. */
export type StepBody = (frame: Frame, n: number) => void;

/** Where to go on when something is thrown, and how high the stack was. */
type Handler = { at: number; height: number; isCatch: boolean };

/** What a generator is told to do when it is woken: to go on, to throw, or to come to an end. */
export type Wake = 'next' | 'throw' | 'return';
/** Why it stopped. `start`: it has its arguments and waits to be asked for the first time. */
export type Pause = 'start' | 'yield' | 'await';

/** Something that the program threw, on its way through this machine. */
export class Thrown {
  readonly value: Value;
  constructor(value: Value) {
    this.value = value;
  }
}
/** A generator that was told to end goes through the same doors as something thrown, except that no `catch` holds it up. */
export class Leaving {
  readonly value: Value;
  constructor(value: Value) {
    this.value = value;
  }
}
/** The program has used up its steps. Nothing in it can hold this up. */
export class OutOfSteps extends Error {}

export class Frame {
  readonly machine: Machine;
  readonly code: FunctionCode;
  readonly words: Int32Array;
  /** A variable that other functions share stands here as a Cell. */
  readonly slots: (Value | Cell)[];
  readonly cells: Cell[];
  readonly context: Context;
  readonly args: Value[];
  readonly stack: Value[] = [];
  readonly handlers: Handler[] = [];
  pc = 0;
  caller: Frame | null = null;
  /** How many stand below it. */
  depth = 0;
  /** Whether whoever started it waits outside the row of frames and gets the result from the machine. */
  isEntry: boolean;
  /** Whether it makes a new object, which is then what it returns. */
  makes: boolean;
  wake: Wake = 'next';
  pause: Pause | null = null;
  /** Numbers it among all calls of this run. */
  readonly call: number;

  constructor(
    machine: Machine, code: FunctionCode, cells: Cell[], context: Context, args: Value[], isEntry: boolean, makes: boolean,
  ) {
    this.machine = machine;
    this.code = code;
    this.words = code.words;
    this.slots = new Array(code.slots).fill(undefined);
    this.cells = cells;
    this.context = context;
    this.args = args;
    this.isEntry = isEntry;
    this.makes = makes;
    this.call = machine.calls++;
  }

  push(value: Value) {
    this.stack.push(value);
  }
  pop(): Value {
    return this.stack.pop();
  }
  /** Takes the last `count` from the stack, in the order in which they came. */
  take(count: number): Value[] {
    return count ? this.stack.splice(this.stack.length - count, count) : [];
  }
}
