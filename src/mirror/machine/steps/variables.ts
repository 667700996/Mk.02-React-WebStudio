/** Variables, and moving things about on the stack. */

import { Cell, type Value } from '../values.ts';
import type { StepBody } from '../frame.ts';

/** In a variable that is known already but has no value yet. */
export const UNSET = Symbol('unset') as unknown as undefined;

const early = (frame: Parameters<StepBody>[0], n: number): never => {
  // The name is put behind the step, for the message alone.
  const name = frame.code.constants[n] as string;
  return frame.machine.fail('ReferenceError', `Cannot access '${name}' before initialization`);
};

export const VARIABLES = {
  CONSTANT: (frame, n) => frame.push(frame.code.constants[n]),
  UNDEFINED: (frame) => frame.push(undefined),
  /** Lays down something that no program can see. */
  HOLLOW: (frame) => frame.push(UNSET),
  DROP(frame) {
    frame.stack.length--;
  },
  /** Copies what lies `n` below the top. */
  COPY: (frame, n) => frame.push(frame.stack[frame.stack.length - 1 - n]),
  /** Takes the top and puts it `n` further down. */
  SINK(frame, n) {
    const value = frame.pop();
    frame.stack.splice(frame.stack.length - n, 0, value);
  },
  /** Brings up what lies `n` below the top. */
  LIFT: (frame, n) => frame.push(frame.stack.splice(frame.stack.length - 1 - n, 1)[0]),

  GET_SLOT: (frame, n) => frame.push(frame.slots[n] as Value),
  SET_SLOT(frame, n) {
    frame.slots[n] = frame.pop();
  },
  /** From now on the variable is shared. What it held stays in it. */
  SHARE(frame, n) {
    frame.slots[n] = new Cell(frame.slots[n] as Value);
  },
  /** A new round of a loop has variables of its own, with the values of the last. */
  RENEW(frame, n) {
    frame.slots[n] = new Cell((frame.slots[n] as Cell).value);
  },
  CLEAR_SLOT(frame, n) {
    frame.slots[n] = UNSET;
  },
  CLEAR_CELL(frame, n) {
    frame.slots[n] = new Cell(UNSET);
  },
  GET_CELL: (frame, n) => frame.push((frame.slots[n] as Cell).value),
  SET_CELL(frame, n) {
    (frame.slots[n] as Cell).value = frame.pop();
  },
  GET_FREE: (frame, n) => frame.push(frame.cells[n].value),
  SET_FREE(frame, n) {
    frame.cells[n].value = frame.pop();
  },
  /** Stands behind the reading of a variable that may come too early. */
  CHECK(frame, n) {
    if (frame.stack[frame.stack.length - 1] === UNSET) early(frame, n);
  },
  IS_FIXED: (frame) => frame.machine.fail('TypeError', 'Assignment to constant variable.'),

  GET_GLOBAL(frame, n) {
    const { machine } = frame;
    const { key } = frame.code.sites[n];
    const { globals } = machine;
    if (!globals.has(machine, key)) machine.fail('ReferenceError', `${String(key)} is not defined`);
    frame.push(globals.get(machine, key));
  },
  /** For `typeof`, which may ask for a name that nobody has given out. */
  FIND_GLOBAL: (frame, n) => frame.push(frame.machine.globals.get(frame.machine, frame.code.sites[n].key)),
  SET_GLOBAL(frame, n) {
    const { machine } = frame;
    const { key } = frame.code.sites[n];
    if (!machine.globals.has(machine, key)) machine.fail('ReferenceError', `${String(key)} is not defined`);
    machine.globals.set(machine, key, frame.pop());
  },

  SELF(frame) {
    const { self } = frame.context;
    if (self === UNSET) frame.machine.fail('ReferenceError', "Must call super constructor in derived class before accessing 'this' or returning from derived constructor");
    frame.push(self);
  },
  TARGET: (frame) => frame.push(frame.context.target),
  CALLEE: (frame) => frame.push(frame.context.callee),
  ARGUMENTS: (frame) => frame.push((frame.context.list ??= frame.machine.list([...frame.context.args]))),
  /** The arguments from the nth on, as a list. */
  REST: (frame, n) => frame.push(frame.machine.list(frame.args.slice(n))),
  PARAMETER: (frame, n) => frame.push(frame.args[n]),

  /** The module of this name, as a promise. */
  BRING: (frame) => frame.push(frame.machine.bring(frame.pop(), frame.code.file.path)),

  /** Tells whoever watches what the last expression came to. */
  NOTE(frame, n) {
    frame.machine.watcher?.(frame, n, frame.stack[frame.stack.length - 1]);
  },
} satisfies Record<string, StepBody>;
