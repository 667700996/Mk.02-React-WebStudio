/**
 * # Writing a program out in steps
 *
 * Every part of the tree knows how to write itself. An expression leaves one value on the stack, a statement leaves nothing. This file
 * holds what all parts share: the function that is being written, its variables, and what has to be tidied up before one may leave a loop
 * or a `try` from its middle.
 */

import { SourceError } from '../../language/lexer.ts';
import type { ArrowFunctionExpression, ClassParts, Expression, FunctionDeclaration, FunctionExpression, Key, Node, Binding, Span, Statement } from '../../language/syntax.ts';
import type { Capture, FunctionCode, SourceFile } from '../frame.ts';
import type { Step } from '../steps.ts';
import type { Guest } from './guest.ts';
import type { Home, Variable, Variables } from './variables.ts';
import { createWriter, type Label, type Writer } from './writer.ts';

/** Something that one is inside of, and how to get out of it. */
export type Control = {
  labels: string[];
  /** Where `break` and `continue` lead, if they mean this. */
  exit: Label | null;
  again: Label | null;
  /** Whether a plain `break` means it. */
  isOpen: boolean;
  /** Tidies up on the way out. */
  leave: () => void;
};

/** A function that is being written. */
export type Scope = {
  home: Home;
  outer: Scope | null;
  writer: Writer;
  captures: Capture[];
  free: Map<Variable, number>;
  controls: Control[];
  isAsync: boolean;
  isGenerator: boolean;
  guest: FunctionCode['guest'];
};

export type AnyFunction = FunctionExpression | ArrowFunctionExpression | FunctionDeclaration;
/** What stands to the left of =, written in two parts: what it needs lies on the stack, and then it can be read and written. */
export type Place = {
  /** How many values it has laid down. */
  size: number;
  /** Takes what was laid down and leaves the value. */
  read(): void;
  /** Leaves what was laid down and adds the value. */
  load(): void;
  /** Takes the value and what was laid down, and leaves the value. */
  store(): void;
};

/** The parts of the compiler, each of which may need any other. */
export type Parts = {
  expression(node: Expression, name?: string): void;
  effect(node: Expression): void;
  key(node: Key, isComputed: boolean): void;
  place(node: Binding, isNew?: boolean): Place;
  /** Takes a value and gives it to the names of a pattern. */
  bind(pattern: Binding, isNew: boolean): void;
  statement(node: Statement, labels?: string[]): void;
  block(body: readonly Statement[]): void;
  /** `method`: for one that stands in an object or a class, all of it from its name on. */
  closure(node: AnyFunction, name: string, method?: Span): void;
  classOf(node: ClassParts & Span, name: string): void;
};

export function createCompiler(file: SourceFile, variables: Variables, isWatched: boolean, guest: Guest | null = null) {
  const parts = {} as Parts;
  /** Until the guest has its place. */
  let isExpected = guest !== null;
  const compiler = {
    file,
    variables,
    isWatched,
    parts,
    here: null as unknown as Scope,
    fail(message: string, node: Span): never {
      throw new SourceError(message, file.source, node.at);
    },
    emit: (step: Step, n = 0) => compiler.here.writer.emit(step, n),
    get write() {
      return compiler.here.writer;
    },
    /** Whatever `run` writes stands for this part of the text. */
    standingFor(node: Span, run: () => void) {
      const { writer } = compiler.here;
      const before = writer.from(node);
      run();
      writer.from(before);
    },

    /** Opens a new function, lets `run` write it, and returns what was written. */
    within(home: Home, shape: Omit<FunctionCode, 'words' | 'places' | 'constants' | 'sites' | 'codes' | 'captures' | 'slots' | 'file' | 'guest'>, run: () => void): FunctionCode {
      const outer = compiler.here as Scope | null;
      const scope: Scope = {
        home, outer, writer: createWriter(file), captures: [], free: new Map(), controls: [], isAsync: shape.isAsync, isGenerator: shape.isGenerator, guest: null,
      };
      compiler.here = scope;
      scope.writer.from(shape.span);
      run();
      compiler.here = outer as Scope;
      return { ...shape, ...scope.writer.finish(), captures: scope.captures, slots: variables.in(home).length, file, guest: scope.guest };
    },

    /** Where a function finds a cell of one further out. Each function in between hands it on. */
    freeAt(scope: Scope, variable: Variable): number {
      const known = scope.free.get(variable);
      if (known !== undefined) return known;
      const outer = scope.outer!;
      const isOwn = variable.home === outer.home;
      const at = scope.captures.push({ isOwn, at: isOwn ? variable.slot : compiler.freeAt(outer, variable) }) - 1;
      scope.free.set(variable, at);
      return at;
    },
    get(variable: Variable, isChecked = false) {
      const { here, emit } = compiler;
      if (variable.home !== here.home) emit('GET_FREE', compiler.freeAt(here, variable));
      else emit(variable.isShared ? 'GET_CELL' : 'GET_SLOT', variable.slot);
      if (isChecked) here.writer.checked(variable.name);
    },
    set(variable: Variable) {
      const { here, emit } = compiler;
      if (variable.home !== here.home) emit('SET_FREE', compiler.freeAt(here, variable));
      else emit(variable.isShared ? 'SET_CELL' : 'SET_SLOT', variable.slot);
    },
    /** What has to happen to a variable when the block begins that gives it out. */
    open(variable: Variable, isEmpty: boolean) {
      if (variable.isLinked) return;
      if (variable.isShared) compiler.emit(isEmpty ? 'CLEAR_CELL' : 'SHARE', variable.slot);
      else if (isEmpty && variable.isEarly) compiler.emit('CLEAR_SLOT', variable.slot);
    },

    /** Leaves everything up to the one that `isMeant`, and returns that. */
    leaveUpTo(isMeant: (control: Control) => boolean): Control | undefined {
      const { here } = compiler;
      const { controls } = here;
      for (let i = controls.length - 1; i >= 0; i--) {
        if (isMeant(controls[i])) return controls[i];
        // Whatever it writes to tidy up is no longer inside of it.
        here.controls = controls.slice(0, i);
        controls[i].leave();
        here.controls = controls;
      }
      return undefined;
    },
    inside(control: Partial<Control>, run: () => void) {
      compiler.here.controls.push({ labels: [], exit: null, again: null, isOpen: false, leave: () => {}, ...control });
      run();
      compiler.here.controls.pop();
    },
    /** Lets whoever watches know what an expression came to. */
    note(node: Node) {
      if (!compiler.isWatched) return;
      const { writer } = compiler.here;
      const before = writer.from(node);
      const place = file.spans.push({ at: node.at, end: node.end }) - 1;
      compiler.emit('NOTE', place);
      if (isExpected && place === guest!.place) {
        const end = seat(guest!.node);
        compiler.emit('NOTE', place);
        writer.put(end);
      }
      writer.from(before);
    },
    /** What is given to a variable can only be another if that is said before it gets there. `finish`: what has to be done to it then. */
    beforeGiving(node: Node, finish = () => {}) {
      if (!isExpected || node.at !== guest!.at || node.end !== guest!.end) return;
      const end = seat(guest!.node, true);
      finish();
      compiler.write.put(end);
    },
  };
  /** Takes the value on top away and lets the guest make another from it, unless it is not wanted now. Whoever asks for this says where that ends. */
  function seat(node: Expression, isBefore = false): Label {
    isExpected = false;
    const { here } = compiler;
    const end = here.writer.label();
    here.guest = { from: here.writer.size(), end, isBefore };
    here.writer.jump('UNLESS_CHANGED', end);
    compiler.open(variables.it!, true);
    compiler.set(variables.it!);
    compiler.isWatched = false;
    parts.expression(node);
    compiler.isWatched = true;
    return end;
  }
  return compiler;
}
export type Compiler = ReturnType<typeof createCompiler>;
