/**
 * # The machine
 *
 * It takes one step after the other from the function on top, until that returns or calls another. Functions of the program never call
 * the machine from within itself, they only lay another frame on top, so a program may go deeper than the page that runs it could. Only
 * where a built-in function needs one of the program, as `sort` does, a second run begins inside the first.
 *
 * Nothing here can hang or harm the page: a program has as many steps as it was given, it sees only the built-in things that it was
 * handed, and whatever goes wrong in it comes out as a value that it has thrown.
 */

import { nameOf, toObject } from './convert.ts';
import { Frame, Leaving, OutOfSteps, Thrown, type ErrorKind, type Follower, type Machine, type Method, type Pause, type Realm, type Wake, type FunctionCode } from './frame.ts';
import { createJobs } from './jobs.ts';
import { handleOf, startWaiting } from './sleepers.ts';
import { BODIES } from './steps.ts';
import { walkOver } from './steps/iteration.ts';
import { UNSET } from './steps/variables.ts';
import {
  Accessor, CONFIGURABLE, ENUMERABLE, Func, HIDDEN, isConstructor, List, Native, Obj, Shape, WRITABLE,
  type Cell, type Key, type NativeBody, type Value,
} from './values.ts';

/** How deep calls may lie in each other. */
const DEEP = 9000;
/** How deep runs may lie in each other, each of which needs room on the stack of the page itself. */
const NESTED = 400;

/** What every function knows of itself from the start, and where it stands. */
const OF_FUNCTIONS = new Shape(false).with('length', CONFIGURABLE).with('name', CONFIGURABLE);

export class Engine implements Machine {
  readonly realm: Realm;
  readonly globals: Obj;
  readonly jobs = createJobs();
  top: Frame | null = null;
  /** What the last entry came to. */
  result: Value = undefined;
  /** How many steps are left. */
  steps: number;
  calls = 0;
  /** Is told of every value of every expression, if the code was written to be watched. */
  watcher: ((frame: Frame, place: number, value: Value) => void) | null = null;
  changer: Machine['changer'] = null;
  follower: Follower | null = null;
  private nested = 0;

  constructor(steps = Infinity) {
    this.steps = steps;
    const object = new Obj(null);
    const behind = (proto: Obj = object) => new Obj(proto);
    const iterator = behind();
    this.realm = {
      object, function: new Native(object, () => undefined), list: new List(object), iterator, generator: behind(iterator), asyncGenerator: behind(), promise: behind(),
    };
    this.globals = behind();
  }

  object = () => new Obj(this.realm.object);
  list = (items: Value[] = []) => new List(this.realm.list, items);
  native(name: string, length: number, run: NativeBody, isClass = false): Native {
    const made = new Native(this.realm.function, run, isClass);
    made.put('length', length, CONFIGURABLE);
    made.put('name', name, CONFIGURABLE);
    return made;
  }
  /** Gives an object built-in functions. */
  equip(target: Obj, methods: Record<string, Method>) {
    for (const [name, [length, run]] of Object.entries(methods)) target.put(name, this.native(name, length, run), HIDDEN);
  }

  /** A built-in class: its constructor, and behind its objects the one that holds their methods. Programs find it under its name. */
  offer(name: string, length: number, behind: Obj, run: NativeBody, own: Record<string, Method> = {}): Native {
    const made = this.native(name, length, run, true);
    made.put('prototype', behind, 0);
    behind.put('constructor', made, HIDDEN);
    this.equip(made, own);
    this.globals.put(name, made, HIDDEN);
    return made;
  }

  accessor = (get?: Obj, set?: Obj) => new Accessor(get, set);

  /** What stands behind a simple value while it is asked for a property. */
  kindOf = (value: Value): Obj => this.realm[typeof value] ?? this.realm.object;
  wrap(value: Exclude<Value, Obj | null | undefined>): Obj {
    const box = new Obj(this.kindOf(value), typeof value);
    box.inner = value;
    if (typeof value === 'string') {
      for (let i = 0; i < value.length; i++) box.put(i, value[i], ENUMERABLE);
      box.put('length', value.length, 0);
    }
    return box;
  }
  objectOf = (value: Value) => toObject(this, value);

  error(kind: ErrorKind, message: string): Obj {
    const error = new Obj(this.realm[kind], 'Error');
    error.put('message', message, HIDDEN);
    error.inner = this.trace();
    return error;
  }
  throw(value: Value): never {
    throw new Thrown(value);
  }
  fail(kind: ErrorKind, message: string): never {
    throw new Thrown(this.error(kind, message));
  }
  /** Lets the machine below do something with simple values, and throws what it refuses as an error of the program. */
  borrow<Result>(run: () => Result): Result {
    try {
      return run();
    } catch (error) {
      if (!(error instanceof Error) || error instanceof OutOfSteps) throw error;
      return this.fail((error.name in this.realm ? error.name : 'Error') as ErrorKind, error.message);
    }
  }
  /** Which function called which, and in what line of what file. */
  trace(): { name: string; path: string; at: number }[] {
    const rows = [];
    for (let frame = this.top; frame; frame = frame.caller) {
      rows.push({ name: frame.code.name, path: frame.code.file.path, at: frame.code.places[Math.max(0, frame.pc - 2)] });
    }
    return rows;
  }
  /** The part of the text that the step at work stands for, as it is called in a message. */
  private spoken(): string {
    const { code, pc } = this.top!;
    const text = code.file.source.slice(code.places[pc - 2], code.places[pc - 1]);
    return text.length > 60 || text.includes('\n') ? '(intermediate value)' : text;
  }
  /** Whoever puts the modules together says how it is done. */
  bring = (name: Value): Obj => this.fail('TypeError', `Failed to resolve module specifier '${String(name)}'`);
  evaluate = (): Value => this.fail('EvalError', 'There is nobody here who reads a text as a program');
  describe = (value: Value) => (this.top ? this.spoken() : nameOf(value));

  /** Calls from outside the frames and waits for what comes back. */
  call(turn: Value, self: Value, args: Value[]): Value {
    if (turn instanceof Native) return this.follower ? this.follower.native(turn, self, args, () => turn.run(this, self, args, undefined)) : turn.run(this, self, args, undefined);
    if (!(turn instanceof Func)) return this.fail('TypeError', `${nameOf(turn)} is not a function`);
    return this.enter(turn, self, args, undefined);
  }
  construct(maker: Value, args: Value[], target: Obj = maker as Obj): Obj {
    if (!isConstructor(maker)) return this.fail('TypeError', `${nameOf(maker)} is not a constructor`);
    if (maker instanceof Native) return (this.follower ? this.follower.native(maker, undefined, args, () => maker.run(this, undefined, args, target)) : maker.run(this, undefined, args, target)) as Obj;
    const func = maker as Func;
    return this.enter(func, this.newborn(func, target), args, target) as Obj;
  }

  private enter(turn: Func, self: Value, args: Value[], target: Obj | undefined): Value {
    if (turn.code.isClass && !target) this.fail('TypeError', `Class constructor ${turn.code.name} cannot be invoked without 'new'`);
    const frame = this.frameOf(turn, self, args, target, true);
    return turn.code.isAsync && !turn.code.isGenerator ? startWaiting(this, frame) : this.run(frame);
  }

  /** The same from within a frame: the function is laid on top, and the run goes on with it. */
  start(from: Frame, turn: Value, self: Value, args: Value[]) {
    if (turn instanceof Func) {
      if (turn.code.isClass) this.fail('TypeError', `Class constructor ${turn.code.name} cannot be invoked without 'new'`);
      if (turn.code.isAsync && !turn.code.isGenerator) from.push(startWaiting(this, this.frameOf(turn, self, args, undefined, true)));
      else this.lay(this.frameOf(turn, self, args, undefined, false));
    } else if (turn instanceof Native) from.push(turn.run(this, self, args, undefined));
    else this.fail('TypeError', `${this.spoken()} is not a function`);
  }
  startNew(from: Frame, maker: Value, args: Value[]) {
    if (!isConstructor(maker)) return this.fail('TypeError', `${this.spoken()} is not a constructor`);
    if (maker instanceof Native) return from.push(maker.run(this, undefined, args, maker));
    this.lay(this.frameOf(maker as Func, this.newborn(maker as Func, maker), args, maker, false));
  }

  /** The object that a class is about to fill. One with a parent has to wait for it from there. */
  private newborn(maker: Func, target: Obj): Value {
    if (maker.code.isDerived) return UNSET;
    const line = target.get(this, 'prototype');
    return new Obj(line instanceof Obj ? line : this.realm.object);
  }
  /** What stands behind the objects that `target` makes, which may be a class that extends the built-in one. */
  lineOf(target: Obj | undefined, usual: Obj): Obj {
    const line = target?.get(this, 'prototype');
    return line instanceof Obj ? line : usual;
  }
  giveFields(made: Obj, maker: Func) {
    if (maker.secretMethods.length) {
      const secrets = (made.secrets ??= new Map());
      for (const { name, property } of maker.secretMethods) secrets.set(name, property);
    }
    if (maker.fields) this.call(maker.fields, made, []);
  }

  private frameOf(turn: Func, self: Value, args: Value[], target: Obj | undefined, isEntry: boolean): Frame {
    const { code } = turn;
    const context = code.isArrow ? turn.context! : { self, target, args, callee: turn };
    if (target && !code.isDerived) this.giveFields(self as Obj, turn);
    return new Frame(this, code, turn.cells, context, args, isEntry, target !== undefined);
  }
  private lay(frame: Frame) {
    frame.caller = this.top;
    frame.depth = (this.top?.depth ?? 0) + 1;
    if (frame.depth > DEEP) this.fail('RangeError', 'Maximum call stack size exceeded');
    this.follower?.entered(frame, this.top);
    this.top = frame;
  }

  /** Lays a frame on top and takes steps until that is gone again. */
  private run(frame: Frame): Value {
    const { top: base, follower } = this;
    const before = follower?.begin();
    if (this.nested > NESTED) this.fail('RangeError', 'Maximum call stack size exceeded');
    this.nested++;
    this.lay(frame);
    try {
      while (this.top !== base) {
        try {
          for (let at = this.top!; at !== base; at = this.top!) {
            const { pc, words } = at;
            at.pc = pc + 2;
            if (--this.steps < 0) throw new OutOfSteps('The program has used up its steps');
            if (follower) follower.step(at, pc);
            else BODIES[words[pc]](at, words[pc + 1]);
          }
        } catch (error) {
          follower?.failed(before!, error as object);
          this.unwind(error, base);
        }
      }
    } finally {
      this.nested--;
      this.top = base;
      follower?.end(before!);
    }
    return this.result;
  }

  /** Looks for someone who catches it, and takes away the frames on the way. */
  private unwind(error: unknown, base: Frame | null) {
    // What is too long or too deep for the machine below is so for the program as well, and it may catch it.
    const thrown = error instanceof RangeError ? new Thrown(this.error('RangeError', error.message)) : error;
    if (!(thrown instanceof Thrown || thrown instanceof Leaving)) throw thrown;
    for (let frame = this.top; frame !== base && frame; frame = frame.caller) {
      while (frame.handlers.length) {
        const { at, height, isCatch } = frame.handlers.pop()!;
        if (isCatch && thrown instanceof Leaving) continue;
        frame.stack.length = height;
        frame.push(isCatch ? thrown.value : (thrown as unknown as Value));
        frame.pc = at;
        this.top = frame;
        this.follower?.caught(frame);
        return;
      }
      frame.pause = null;
      this.top = frame.caller;
      if (thrown instanceof Leaving) {
        this.result = thrown.value;
        return;
      }
    }
    throw thrown;
  }

  /** Takes the function on top away in the middle of its work. */
  pause(frame: Frame, why: Pause, value: Value) {
    frame.pause = why;
    this.top = frame.caller;
    const given = why === 'start' ? handleOf(this, frame) : value;
    if (frame.isEntry) this.result = given;
    else this.top!.push(given);
  }
  /** And goes on with it. `wake`: null for one that has not begun. */
  resume(frame: Frame, wake: Wake | null, value: Value): Value {
    frame.isEntry = true;
    frame.pause = null;
    if (wake) {
      frame.wake = wake;
      frame.push(value);
    }
    return this.run(frame);
  }

  /** A new function, with the variables around it that it speaks of. */
  close(frame: Frame, code: FunctionCode): Func {
    const cells = code.captures.map(({ isOwn, at }) => (isOwn ? (frame.slots[at] as Cell) : frame.cells[at]));
    const kind = code.isGenerator ? (code.isAsync ? 'AsyncGeneratorFunction' : 'GeneratorFunction') : code.isAsync ? 'AsyncFunction' : 'function';
    const made = new Func(this.realm[kind], code, cells, code.isArrow ? frame.context : null);
    made.shape = OF_FUNCTIONS;
    made.values = [code.length, code.name];
    if (code.isClass) return made;
    if (code.isGenerator) made.put('prototype', new Obj(code.isAsync ? this.realm.asyncGenerator : this.realm.generator), WRITABLE);
    else if (code.makes) {
      const behind = this.object();
      behind.put('constructor', made, HIDDEN);
      made.put('prototype', behind, WRITABLE);
    }
    return made;
  }

  isMadeBy(value: Value, maker: Obj): boolean {
    const line = maker.get(this, 'prototype');
    if (!(value instanceof Obj)) return false;
    if (!(line instanceof Obj)) return this.fail('TypeError', "Function has non-object prototype in instanceof check");
    for (let at = value.proto; at; at = at.proto) if (at === line) return true;
    return false;
  }
  /** Copies what shows of one object into another, except for some names. */
  copyInto(target: Obj, source: Value, except: readonly Key[]) {
    if (source === undefined || source === null) return;
    const from = this.objectOf(source);
    for (const key of from.keys()) {
      if (!except.includes(key) && (from.own(key)?.flags ?? 0) & ENUMERABLE) target.put(key, from.get(this, key));
    }
  }
  each(source: Value, visit: (value: Value) => void) {
    const walk = walkOver(this, source);
    while (walk.next()) {
      try {
        visit(walk.value);
      } catch (error) {
        walk.close();
        throw error;
      }
    }
  }
  /** Whether going through a list means to take its places one by one, because nobody has changed what that means. */
  isPlainList(list: List): boolean {
    const { realm } = this;
    return list.proto === realm.list && !list.own(Symbol.iterator)
      && realm.list.own(Symbol.iterator)?.value === realm.listWalk && realm.listIterator.own('next')?.value === realm.listStep;
  }
  /** A regular expression. Which kind is for the built-in things to say. */
  pattern = (source: string, flags: string) => this.construct(this.globals.get(this, 'RegExp'), [source, flags]);
}
