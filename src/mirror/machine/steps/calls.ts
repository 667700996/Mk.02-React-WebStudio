/** Going elsewhere: to another step, into a function, back out of it, and up to whoever catches what is thrown. */

import { Leaving, Thrown, type Frame, type StepBody } from '../frame.ts';
import { List, Obj, type Value } from '../values.ts';
import { templateOf } from './properties.ts';
import { UNSET } from './variables.ts';

const top = (frame: Frame) => frame.stack[frame.stack.length - 1];
const isNone = (value: Value) => value === undefined || value === null;

/** Below the arguments lies the function, and below that the one it is called on. */
function call(frame: Frame, args: Value[]) {
  const turn = frame.pop();
  const self = frame.pop();
  frame.machine.start(frame, turn, self, args);
}

function make(frame: Frame, args: Value[]) {
  const maker = frame.pop();
  frame.machine.startNew(frame, maker, args);
}

/** `super(…)`: the parent makes the object, and then it gets the fields of this class. */
function makeParent(frame: Frame, args: Value[]) {
  const { machine, context } = frame;
  const made = machine.construct(context.callee.proto, args, context.target as Obj);
  if (context.self !== UNSET) machine.fail('ReferenceError', 'Super constructor may only be called once');
  context.self = made;
  machine.giveFields(made, context.callee);
  frame.push(made);
}

const takeList = (frame: Frame) => (frame.pop() as List).items;

export const CALLS = {
  JUMP(frame, n) {
    frame.pc = n;
  },
  JUMP_IF(frame, n) {
    if (frame.pop()) frame.pc = n;
  },
  JUMP_UNLESS(frame, n) {
    if (!frame.pop()) frame.pc = n;
  },
  /** These keep the value if they go on with it, and drop it if another takes its place. */
  OR(frame, n) {
    if (top(frame)) frame.pc = n;
    else frame.stack.length--;
  },
  AND(frame, n) {
    if (!top(frame)) frame.pc = n;
    else frame.stack.length--;
  },
  IF_NONE(frame, n) {
    if (!isNone(top(frame))) frame.pc = n;
    else frame.stack.length--;
  },
  IF_MISSING(frame, n) {
    if (top(frame) !== undefined) frame.pc = n;
    else frame.stack.length--;
  },
  /** `a?.b`: with nothing in hand the whole chain is undefined. */
  SKIP(frame, n) {
    if (!isNone(top(frame))) return;
    frame.stack[frame.stack.length - 1] = undefined;
    frame.pc = n;
  },
  /** `a.b?.()`, where the one that it would have been called on lies below. */
  SKIP_CALL(frame, n) {
    if (!isNone(top(frame))) return;
    frame.stack.length--;
    frame.stack[frame.stack.length - 1] = undefined;
    frame.pc = n;
  },
  /** For a case of a switch: the value that is compared goes away only when its case is found. */
  CASE(frame, n) {
    const value = frame.pop();
    if (top(frame) !== value) return;
    frame.stack.length--;
    frame.pc = n;
  },

  CLOSURE: (frame, n) => frame.push(frame.machine.close(frame, frame.code.codes[n])),
  /** The method on top belongs to the object that lies `n` below it. */
  AT_HOME(frame, n) {
    (top(frame) as Obj & { home: Obj }).home = frame.stack[frame.stack.length - 1 - n] as Obj;
  },
  CALL: (frame, n) => call(frame, frame.take(n)),
  CALL_LIST: (frame) => call(frame, takeList(frame)),
  NEW: (frame, n) => make(frame, frame.take(n)),
  NEW_LIST: (frame) => make(frame, takeList(frame)),
  SUPER: (frame, n) => makeParent(frame, frame.take(n)),
  SUPER_LIST: (frame) => makeParent(frame, takeList(frame)),
  /** The texts of a template before a tag. They are made when it is used for the first time. */
  TEMPLATE(frame, n) {
    const { constants } = frame.code;
    const cooked = constants[n] as unknown as Value[];
    if (Array.isArray(cooked)) constants[n] = templateOf(frame, [...cooked], [...(constants[n + 1] as unknown as Value[])]);
    frame.push(constants[n]);
  },

  RETURN(frame) {
    const { machine, caller, context, code } = frame;
    let value = frame.pop();
    if (frame.makes && !(value instanceof Obj)) {
      if (code.isDerived && value !== undefined) machine.fail('TypeError', 'Derived constructors may only return object or undefined');
      if (context.self === UNSET) machine.fail('ReferenceError', "Must call super constructor in derived class before accessing 'this' or returning from derived constructor");
      value = context.self;
    }
    frame.pause = null;
    machine.top = caller;
    if (frame.isEntry) machine.result = value;
    else caller!.push(value);
  },

  TRY: (frame, n) => void frame.handlers.push({ at: n, height: frame.stack.length, isCatch: true }),
  /** Also held up by a generator that is told to end. What was thrown lies on the stack in its wrapping. */
  TRY_ALWAYS: (frame, n) => void frame.handlers.push({ at: n, height: frame.stack.length, isCatch: false }),
  END_TRY(frame) {
    frame.handlers.length--;
  },
  THROW(frame) {
    throw new Thrown(frame.pop());
  },
  THROW_ON(frame) {
    throw frame.pop();
  },
  /** Into the part that runs in any case. It knows the way back from the stack. */
  VISIT(frame, n) {
    frame.push(frame.pc);
    frame.pc = n;
  },
  COME_BACK(frame) {
    frame.pc = frame.pop() as number;
  },

  /** A generator has its arguments. Whoever called it gets the handle that wakes it. */
  START: (frame) => frame.machine.pause(frame, 'start', undefined),
  YIELD: (frame) => frame.machine.pause(frame, 'yield', frame.pop()),
  AWAIT: (frame) => frame.machine.pause(frame, 'await', frame.pop()),
  /** A generator that waits also waits for what it is told to end with. Otherwise it goes to `n`. */
  UNLESS_ENDED(frame, n) {
    if (frame.wake === 'return') frame.wake = 'next';
    else frame.pc = n;
  },
  END_ALL_THE_SAME(frame) {
    if (frame.wake === 'next') frame.wake = 'return';
  },
  /** Whatever came of it is of no interest. */
  FORGET(frame) {
    frame.wake = 'next';
    frame.pop();
  },
  LEAVE(frame) {
    throw new Leaving(frame.pop());
  },
  /** Stands behind each of them and looks how it was woken. What it was given lies on the stack. */
  WOKEN(frame) {
    const { wake } = frame;
    frame.wake = 'next';
    if (wake === 'throw') throw new Thrown(frame.pop());
    if (wake === 'return') throw new Leaving(frame.pop());
  },
} satisfies Record<string, StepBody>;
