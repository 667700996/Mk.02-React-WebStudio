/**
 * # What a step hands on
 *
 * For every step of the machine it is said here what becomes of the events behind the values that it takes, moves and lays down. Most take
 * a few values and make one of them. Those that only move a value leave its event as it is: that a variable was read says nothing about
 * where its value is from.
 *
 * Each rule lets the step itself run at the right moment, since some of what it wants to know is gone afterwards, and some not yet there
 * before.
 */

import type { Frame } from '../machine/frame.ts';
import { NUMBER_OF, type Step } from '../machine/steps.ts';
import { Row } from '../machine/builtins/memory.ts';
import { Accessor, Func, List, Native, Obj, type Cell, type Value } from '../machine/values.ts';
import type { Ledger, Rule, Shadow } from './ledger.ts';
import { eachWriter, idsOf, markNew, markOf, partOf, rowOf, simpleKey, writePlace } from './marks.ts';
import { KIND, type Kind } from './trail.ts';

/** Nothing happens to any event. */
const still: Rule = (_, __, frame, n, run) => run(frame, n);

/** Takes so many values and makes one of them. What functions say that are asked on the way counts as well. */
const makes = (takes: number | ((n: number) => number), gives = 1, kind: Kind = KIND.made): Rule => (t, mark, frame, n, run) => {
  const { stack } = mark;
  const count = typeof takes === 'number' ? takes : takes(n);
  const from = t.came.length;
  const height = stack.length - count;
  mark.one = stack[height] ?? 0;
  mark.other = stack[height + 1] ?? 0;
  run(frame, n);
  const id = t.event(mark, kind);
  for (let i = height; i < stack.length; i++) t.trail.link(stack[i]);
  t.answers(from);
  stack.length = height;
  for (let i = 0; i < gives; i++) {
    stack.push(id);
    const value = frame.stack[frame.stack.length - gives + i];
    if (value instanceof Obj && !value.mark) markNew(value, id);
  }
};
/** Takes values away and lays down nothing. */
const takes = (count: number): Rule => (t, mark, frame, n, run) => {
  const from = t.came.length;
  mark.one = mark.stack[mark.stack.length - 1] ?? 0;
  mark.other = mark.stack[mark.stack.length - 2] ?? 0;
  run(frame, n);
  t.came.length = from;
  mark.stack.length -= count;
};

/** A step that may go two ways. `height`: how high the stack is below anything that one of the ways lays down. */
function decide(t: Ledger, mark: Shadow, frame: Frame, height: number, links: readonly number[], from = t.came.length) {
  // Not all that depends on it counts as its place, but only the question.
  const isNoted = mark.noted.id === links[0];
  const id = t.trail.add(KIND.decided, isNoted ? mark.noted.place : mark.here, mark.control);
  if (isNoted && mark.noted.moment >= 0) t.trail.see(id, mark.noted.moment);
  for (const each of links) t.trail.link(each);
  t.answers(from);
  reach(t, mark, frame, height, id);
  return id;
}
/** From this step on a decision is in charge. */
function reach(t: Ledger, mark: Shadow, frame: Frame, height: number, id: number) {
  const at = mark.here - mark.base;
  if (frame.pc !== mark.regions.ends[at]) t.open(mark, id, at, height);
  else t.passes(mark, frame, at, id);
}
const forks: Rule = (t, mark, frame, n, run) => {
  const asked = mark.stack.pop()!;
  run(frame, n);
  decide(t, mark, frame, mark.stack.length, [asked]);
};
/** A way was not taken, which is of no interest unless something would have been given to a variable there. */
function undone(t: Ledger, mark: Shadow, frame: Frame, asked: number) {
  if (mark.regions.givenFrom(mark.here - mark.base).length) decide(t, mark, frame, mark.stack.length, [asked]);
}
/** `a?.b`: if there is nothing in hand, undefined takes its place. */
const skips: Rule = (t, mark, frame, n, run) => {
  const { stack } = mark;
  const asked = stack[stack.length - 1];
  const { pc } = frame;
  run(frame, n);
  if (frame.pc === pc) return void decide(t, mark, frame, frame.stack.length, [asked]);
  stack.length = frame.stack.length;
  stack[stack.length - 1] = t.event(mark);
  t.trail.link(asked);
  undone(t, mark, frame, asked);
};

/** Reads a property. `takes`: how many values are used up. `isComputed`: whether its name lies on the stack. */
const reads = (count: number, isComputed: boolean): Rule => (t, mark, frame, n, run) => {
  const { stack } = mark;
  const from = t.came.length;
  const name = isComputed ? frame.stack[frame.stack.length - 1] : undefined;
  const target = frame.stack[frame.stack.length - (isComputed ? 2 : 1)];
  const targetId = stack[stack.length - (isComputed ? 2 : 1)];
  const nameId = isComputed ? stack[stack.length - 1] : 0;
  mark.one = targetId;
  mark.other = nameId;
  const found: number[] = [];
  // A text has no marks, and what one takes out of it is a part of it.
  let isPart = !(target instanceof Obj);
  const key = isComputed ? simpleKey(name) : frame.code.sites[n].key;
  if (target instanceof Obj && key !== null) {
    eachWriter(target, key, (id, isOnlyPart) => {
      found.push(id);
      isPart ||= isOnlyPart;
    });
  }
  const moved = target instanceof List && typeof key === 'number' ? markOf(target).moved : 0;
  run(frame, n);
  const value = frame.stack[frame.stack.length - 1];
  stack.length -= count;
  // A built-in method is where it always was.
  if (value instanceof Native && !found.some(Boolean) && t.came.length === from) return void stack.push(0);
  // What a function said that was asked for it is what it came to.
  const isAnswered = t.came.length > from;
  if (t.came.length === from + 1 && !isComputed && !found.some(Boolean)) return void stack.push(t.came.pop()!);
  isPart ||= !found.length;
  // An object that is a name has to be asked for it, and what it says is not what is found under that.
  const id = t.event(mark, key === null || (isPart && !isAnswered) ? KIND.made : KIND.read);
  // Who wrote the function that was asked only said whom to ask.
  for (const each of found) t.trail.link(each, isAnswered);
  // If nobody knows what is in there, it is from where all of it is from.
  t.trail.link(targetId, target instanceof Obj && (found.length > 0 || isAnswered));
  t.trail.link(nameId, true);
  t.trail.link(moved, true);
  t.answers(from);
  stack.push(id);
  if (value instanceof Obj && !value.mark) markNew(value, id);
};

/** Writes a property of the object that lies below. `isLast`: takes that away as well and leaves the value, as an assignment does. */
const writes = (isComputed: boolean, isLast: boolean, isSetter = false): Rule => (t, mark, frame, n, run) => {
  const { stack } = mark;
  const from = t.came.length;
  const below = isComputed ? 3 : 2;
  const target = frame.stack[frame.stack.length - below];
  const [targetId, nameId, valueId] = [stack[stack.length - below], isComputed ? stack[stack.length - 2] : 0, stack[stack.length - 1]];
  const key = isComputed ? simpleKey(frame.stack[frame.stack.length - 2]) : frame.code.sites[n].key;
  mark.one = targetId;
  mark.other = valueId;
  const { calls } = frame.machine;
  const value = frame.stack[frame.stack.length - 1];
  const length = target instanceof List ? target.items.length : 0;
  run(frame, n);
  const isSimple = frame.machine.calls === calls;
  stack.length -= below - Number(!isLast);
  // How long a list is now does not depend on what was put into it, but on where.
  let size = 0;
  if (isSimple && target instanceof List && (key === 'length' || target.items.length !== length)) {
    size = t.event(mark, KIND.changed);
    t.trail.link(key === 'length' ? valueId : nameId);
    if (key !== 'length') t.trail.link(markOf(target).size || markOf(target).base);
  }
  let id = valueId;
  // In an object that is just being written out the value says enough.
  if (isLast || isComputed || valueId <= mark.since) {
    id = t.event(mark, KIND.written);
    t.trail.link(valueId);
    t.trail.link(nameId, true);
    if (isLast) t.trail.link(targetId, true);
    t.answers(from);
  }
  if (isSimple && target instanceof Obj && key !== null) {
    // A typed array may have made another number of it.
    if (target instanceof Row && typeof key === 'number' && !Object.is(target.items[key], value)) t.trail.turn(id, KIND.fitted);
    // Who reads it asks the getter, if there is one.
    const pair = isSetter ? target.own(key)?.value : null;
    if (!(pair instanceof Accessor && pair.get)) writePlace(target, key, id);
    if (size) markOf(target).size = size;
  }
  else if (target instanceof Obj && key === null) t.spoil(target, id);
  if (isLast) stack.push(id);
};

/** A call of any kind. `fixed`: what lies below the arguments. */
const calls = (kind: 'call' | 'new' | 'super', isList: boolean): Rule => (t, mark, frame, n, run) => {
  const { stack } = mark;
  const values = frame.stack;
  const count = isList ? 1 : n;
  const at = stack.length - count;
  const list = isList ? (values[values.length - 1] as List) : null;
  const args = list ? list.items.slice() : values.slice(at);
  const ids = list ? idsOf(t.trail, list) : stack.slice(at);
  const turn: Value = kind === 'super' ? frame.context.callee.proto : values[at - 1];
  const turnId = kind === 'super' ? 0 : stack[at - 1];
  const self = kind === 'call' ? values[at - 2] : undefined;
  const selfId = kind === 'call' ? stack[at - 2] : 0;
  const height = at - { call: 2, new: 1, super: 0 }[kind];
  const from = t.came.length;
  const done = (id: number) => {
    stack.length = height;
    stack.push(id);
    if (kind === 'super') frame.context.mark = id;
  };
  if (!(turn instanceof Func)) {
    mark.one = turnId;
    mark.other = selfId;
    const id = t.outside(mark, turn, self, selfId, { values: args, ids }, () => {
      run(frame, n);
      return frame.stack[frame.stack.length - 1];
    });
    return done(id);
  }
  const id = t.event(mark, KIND.called);
  t.trail.link(turnId, true);
  t.coming = { code: turn.code, id, self: kind === 'call' ? selfId : id, args: ids };
  stack.length = height;
  mark.one = id;
  run(frame, n);
  t.coming = null;
  // It runs on top now and will lay down what it returns itself, unless it was run to its end already, or has to wait.
  if (frame.stack.length === height) {
    // What was run for the fields of a new object has come to nothing that anybody asks for.
    t.came.length = from;
    return;
  }
  const value = frame.stack[frame.stack.length - 1];
  const last = t.came[t.came.length - 1];
  const isOne = kind === 'super' && t.came.length === from + 1;
  const made = isOne ? last : t.event(mark);
  if (!isOne) {
    t.trail.link(id);
    t.answers(from);
  }
  t.came.length = from;
  done(made);
  if (value instanceof Obj && !value.mark) markNew(value, made);
};

/** Hands a value to whoever called or woke this function. */
function hand(t: Ledger, frame: Frame, caller: Frame | null, isEntry: boolean, id: number) {
  t.returned = id;
  if (isEntry) t.comes(id, frame.machine.result);
  else (caller!.mark as Shadow).stack.push(id);
}
/** Stops in the middle. */
const pauses = (isWaiting: boolean): Rule => (t, mark, frame, n, run) => {
  const { caller, isEntry } = frame;
  const given = mark.stack.pop()!;
  if (isWaiting) mark.wait = given;
  const id = t.event(mark, KIND.returned);
  t.trail.link(given);
  run(frame, n);
  hand(t, frame, caller, isEntry, id);
};

const slot = (frame: Frame, n: number) => frame.slots[n] as Cell;
const lifts = (from: (mark: Shadow, frame: Frame, n: number) => number): Rule => (_, mark, frame, n, run) => {
  mark.stack.push(from(mark, frame, n));
  run(frame, n);
};

/** What wrote this in the results that functions came back with. */
const taken = (t: Ledger, from: number, name: 'value' | 'done') => t.results(from).flatMap((result) => writersOf(t, result, name));
function writersOf(t: Ledger, result: Value, name: 'value' | 'done'): number[] {
  const found: number[] = [];
  if (result instanceof Obj) eachWriter(result, name, (id, isPart) => found.push(isPart ? partOf(t.trail, id) : id));
  return found;
}

/** Something that is gone through one by one. Of a plain list it is known where one is. */
type Walked = { list?: List; at?: number; isDone: boolean };
/** The next thing of a walk that lies `below` the top. Gives the links that decide whether there is one, and that are in it. */
function next(t: Ledger, mark: Shadow, frame: Frame, below: number, run: () => void) {
  const walk = frame.stack[frame.stack.length - 1 - below] as unknown as Walked;
  const walkId = mark.stack[mark.stack.length - 1 - below];
  const from = t.came.length;
  const { list, at = 0 } = walk;
  const inIt: number[] = [];
  const whether = [walkId];
  if (list) {
    if (at < list.items.length) eachWriter(list, at, (id, isPart) => inIt.push(isPart ? partOf(t.trail, id || walkId) : id));
    eachWriter(list, 'length', (id) => whether.push(id));
    whether.push(markOf(list).moved);
  }
  mark.one = walkId;
  t.found = 0;
  run();
  if (!list) {
    whether.push(...t.came.slice(from), ...taken(t, from, 'done'));
    inIt.push(...(t.found ? [t.found] : [...t.came.slice(from), ...taken(t, from, 'value')]));
  }
  t.came.length = from;
  return { whether, inIt, kind: inIt.length === 1 && (list || t.found) ? KIND.read : KIND.made };
}
const walkStep: Rule = (t, mark, frame, n, run) => {
  const height = frame.stack.length;
  const { whether, inIt, kind } = next(t, mark, frame, 0, () => run(frame, n));
  const id = decide(t, mark, frame, height, whether);
  if (frame.stack.length === height) return;
  mark.stack.push(t.event(mark, kind));
  for (const each of inIt) t.trail.link(each);
  t.trail.link(id, true);
};

/** The events of things that an iterator of the program has given out one after the other, by itself or each in a result. Null if it was not like that. */
function saidOneByOne(t: Ledger, from: number, given: readonly Value[]): number[] | null {
  const said = t.results(from);
  let at = 0;
  const ids: number[] = [];
  for (const each of given) {
    let id = 0;
    for (; at < said.length && !id; at++) {
      const result = said[at];
      if (Object.is(result, each)) id = t.came[from + at];
      else if (result instanceof Obj && Object.is(result.own('value')?.value, each)) [id = 0] = writersOf(t, result, 'value');
    }
    if (!id) return null;
    ids.push(id);
  }
  return ids;
}

/** `…` adds to an object that is being written out, or takes what is left of one. */
const spreads = (step: Rule, below: (n: number) => number): Rule => (t, mark, frame, n, run) => {
  const source = frame.stack[frame.stack.length - 1 - below(n)];
  const sourceId = mark.stack[mark.stack.length - 1 - below(n)];
  const from = t.came.length;
  let answerTo: ReturnType<Ledger['answersSince']> | null = null;
  step(t, mark, frame, n, (...given) => {
    run(...given);
    answerTo = t.answersSince(from);
  });
  const target = frame.stack[frame.stack.length - 1] as Obj;
  // The letters of a text are its places.
  if (typeof source === 'string') for (let i = 0; i < source.length; i++) writePlace(target, i, partOf(t.trail, sourceId));
  if (!(source instanceof Obj)) return;
  for (const key of source.keys()) {
    const own = target.own(key);
    if (!own) continue;
    let only = 0;
    if (source.own(key)?.value instanceof Accessor) only = answerTo!(own.value as Value);
    else eachWriter(source, key, (id, isPart) => (only = isPart ? partOf(t.trail, id) : id));
    writePlace(target, key, only || partOf(t.trail, sourceId));
  }
};

/** Whatever goes through something is nothing that the program could see. */
const WALKS = makes(1, 1, KIND.gathered);

const BY_NAME: Record<Step, Rule> = {
  CONSTANT: spells,
  UNDEFINED: spells,
  HOLLOW: lifts(() => 0),
  DROP: takes(1),
  COPY: lifts(({ stack }, _, n) => stack[stack.length - 1 - n]),
  SINK(_, { stack }, frame, n, run) {
    run(frame, n);
    const id = stack.pop()!;
    stack.splice(stack.length - n, 0, id);
  },
  LIFT(_, { stack }, frame, n, run) {
    run(frame, n);
    stack.push(stack.splice(stack.length - 1 - n, 1)[0]);
  },
  GET_SLOT: lifts((mark, _, n) => mark.slots[n]),
  SET_SLOT(t, mark, frame, n, run) {
    run(frame, n);
    mark.slots[n] = t.kept(mark, mark.stack.pop()!);
  },
  SHARE(_, mark, frame, n, run) {
    run(frame, n);
    slot(frame, n).mark = mark.slots[n];
  },
  RENEW(_, __, frame, n, run) {
    const { mark } = slot(frame, n);
    run(frame, n);
    slot(frame, n).mark = mark;
  },
  CLEAR_SLOT: still,
  CLEAR_CELL: still,
  GET_CELL: lifts((_, frame, n) => slot(frame, n).mark),
  SET_CELL(t, mark, frame, n, run) {
    run(frame, n);
    slot(frame, n).mark = t.kept(mark, mark.stack.pop()!);
  },
  GET_FREE: lifts((_, frame, n) => frame.cells[n].mark),
  SET_FREE(t, mark, frame, n, run) {
    run(frame, n);
    frame.cells[n].mark = t.kept(mark, mark.stack.pop()!);
  },
  CHECK: still,
  IS_FIXED: still,
  GET_GLOBAL: lifts((_, frame, n) => {
    let found = 0;
    eachWriter(frame.machine.globals, frame.code.sites[n].key, (id) => (found = id));
    return found;
  }),
  FIND_GLOBAL: lifts(() => 0),
  SET_GLOBAL(t, mark, frame, n, run) {
    run(frame, n);
    writePlace(frame.machine.globals, frame.code.sites[n].key, t.kept(mark, mark.stack.pop()!));
  },
  SELF: lifts((_, frame) => frame.context.mark ?? 0),
  TARGET: lifts((mark) => mark.call),
  CALLEE: lifts((mark) => mark.call),
  ARGUMENTS(t, mark, frame, n, run) {
    run(frame, n);
    const made = frame.stack[frame.stack.length - 1] as Obj;
    if (!made.mark) {
      markNew(made, mark.call);
      mark.args.forEach((id, i) => writePlace(made, i, id));
    }
    mark.stack.push(mark.call);
  },
  REST(t, mark, frame, n, run) {
    run(frame, n);
    const id = t.event(mark, KIND.given);
    const list = frame.stack[frame.stack.length - 1] as List;
    markNew(list, id);
    markOf(list).row = mark.args.slice(n);
    mark.stack.push(id);
  },
  PARAMETER(t, mark, frame, n, run) {
    run(frame, n);
    const given = mark.args[n] ?? 0;
    // A built-in function that calls it may have made something for it on the way, or only counted.
    mark.stack.push(t.event(mark, given === mark.call || n === mark.counted ? KIND.made : KIND.given));
    if (n !== mark.counted) t.trail.link(given);
  },
  BRING: makes(1),
  NOTE(t, mark, frame, n, run) {
    const id = mark.stack[mark.stack.length - 1];
    const made = t.trail.placeOf(id) - mark.base;
    const { places } = frame.code;
    const here = mark.here - mark.base;
    const holds = (outer: number, inner: number) => places[outer * 2] <= places[inner * 2] && places[outer * 2 + 1] >= places[inner * 2 + 1];
    // What was put into a variable before this is only looked at here. A name in a pattern gets what the whole pattern takes.
    const isHere = made >= 0 && made < places.length / 2 && (holds(here, made) || holds(made, here));
    if (isHere) t.trail.settle(id, mark.here);
    mark.noted = { id, place: mark.here, isHere, moment: -1 };
    run(frame, n);
  },

  ADD: makes(2), SUBTRACT: makes(2), MULTIPLY: makes(2), DIVIDE: makes(2), REMAINDER: makes(2), POWER: makes(2),
  BIT_AND: makes(2), BIT_OR: makes(2), BIT_XOR: makes(2), SHIFT_LEFT: makes(2), SHIFT_RIGHT: makes(2), SHIFT_RIGHT_FILL: makes(2),
  LESS: makes(2), LESS_OR_SAME: makes(2), MORE: makes(2), MORE_OR_SAME: makes(2), SAME: makes(2), NOT_SAME: makes(2), EQUAL: makes(2), NOT_EQUAL: makes(2),
  NOT: makes(1), NEGATE: makes(1), TO_NUMBER: makes(1), FLIP: makes(1), UP: makes(1), DOWN: makes(1), TYPE_OF: makes(1),
  // These change nothing about most values, and who wants to know why would only be led to the same place again.
  TO_NUMERIC: turned, TO_TEXT: turned, TO_KEY: turned,
  IN(t, mark, frame, n, run) {
    const target = frame.stack[frame.stack.length - 1];
    const key = simpleKey(frame.stack[frame.stack.length - 2]);
    const found: number[] = [];
    if (target instanceof Obj && key !== null) eachWriter(target, key, (id) => found.push(id));
    BOTH(t, mark, frame, n, run);
    // It was the last that began, so more may be said about it.
    for (const each of found) t.trail.link(each);
  },
  INSTANCE_OF: makes(2),

  JUMP: still, UNLESS_CHANGED: still,
  JUMP_IF: forks,
  JUMP_UNLESS: forks,
  OR: shortens, AND: shortens, IF_NONE: shortens, IF_MISSING: shortens,
  SKIP: skips,
  SKIP_CALL: skips,
  CASE(t, mark, frame, n, run) {
    const { stack } = mark;
    const both = stack.slice(-2);
    run(frame, n);
    stack.length = frame.stack.length;
    decide(t, mark, frame, stack.length, both);
  },
  CLOSURE: spells,
  AT_HOME: still,
  CALL: calls('call', false),
  CALL_LIST: calls('call', true),
  NEW: calls('new', false),
  NEW_LIST: calls('new', true),
  SUPER: calls('super', false),
  SUPER_LIST: calls('super', true),
  TEMPLATE: spells,
  RETURN(t, mark, frame, n, run) {
    const { caller, isEntry, makes: isMaker, context } = frame;
    const value = frame.stack[frame.stack.length - 1];
    const given = mark.stack.pop()!;
    t.leaves(mark, frame);
    run(frame, n);
    let id = context.mark ?? mark.call;
    if (!isMaker || value instanceof Obj) {
      id = t.event(mark, KIND.returned);
      t.trail.link(given);
    }
    hand(t, frame, caller, isEntry, id);
  },
  TRY(_, mark, frame, n, run) {
    run(frame, n);
    mark.tries.push({ under: mark.under.length, at: mark.here - mark.base });
  },
  TRY_ALWAYS(_, mark, frame, n, run) {
    run(frame, n);
    mark.tries.push({ under: mark.under.length, at: mark.here - mark.base });
  },
  END_TRY(_, mark, frame, n, run) {
    run(frame, n);
    mark.tries.length--;
  },
  THROW(t, mark, frame, n, run) {
    const given = mark.stack.pop()!;
    t.throws(t.event(mark, KIND.thrown));
    t.trail.link(given);
    run(frame, n);
  },
  THROW_ON(t, mark, frame, n, run) {
    t.throws(mark.stack.pop()!);
    run(frame, n);
  },
  // All ways meet in a `finally`, and part again behind it. What decided before is what decides then.
  // Where to come back to is no value of the program, so this is less than 0.
  VISIT: lifts(({ control, call }) => (control === call ? 0 : -control)),
  COME_BACK(t, mark, frame, n, run) {
    const given = -mark.stack.pop()!;
    run(frame, n);
    if (!given || !mark.regions.isFork(mark.here - mark.base)) return;
    const id = t.trail.add(KIND.decided, t.trail.placeOf(given), mark.control);
    t.trail.link(given);
    reach(t, mark, frame, mark.stack.length, id);
  },
  START(t, mark, frame, n, run) {
    const { caller, isEntry } = frame;
    run(frame, n);
    const handle = isEntry ? frame.machine.result : caller!.stack[caller!.stack.length - 1];
    if (handle instanceof Obj) markNew(handle, mark.call);
    hand(t, frame, caller, isEntry, mark.call);
  },
  YIELD: pauses(false),
  AWAIT: pauses(true),
  UNLESS_ENDED(t, mark, frame, n, run) {
    run(frame, n);
    decide(t, mark, frame, frame.stack.length, [mark.stack[mark.stack.length - 1]]);
  },
  END_ALL_THE_SAME: still,
  FORGET: takes(1),
  LEAVE(t, mark, frame, n, run) {
    t.throws(mark.stack.pop()!);
    run(frame, n);
  },
  WOKEN(t, mark, frame, n, run) {
    if (frame.wake !== 'next') t.throws(mark.stack.pop()!);
    run(frame, n);
  },

  GET: reads(1, false),
  GET_METHOD: reads(0, false),
  GET_AT: reads(2, true),
  GET_METHOD_AT: reads(1, true),
  SET: writes(false, true),
  SET_AT: writes(true, true),
  DELETE: removes(false),
  DELETE_AT: removes(true),
  GET_SECRET: secretly(false),
  SET_SECRET: secretly(true),
  GET_SUPER: makes(1),
  SET_SUPER(t, mark, frame, n, run) {
    const key = simpleKey(frame.stack[frame.stack.length - 2]);
    BOTH(t, mark, frame, n, run);
    const { self } = frame.context;
    if (self instanceof Obj && key !== null) writePlace(self, key, mark.stack[mark.stack.length - 1]);
  },
  IS_THERE: takes(1),
  OBJECT: makes(0),
  PUT: writes(false, false),
  PUT_AT: writes(true, false),
  PUT_GETTER: writes(true, false),
  PUT_SETTER: writes(true, false, true),
  PUT_METHOD: writes(true, false),
  SET_LINE: takes(1),
  SPREAD_INTO: spreads(takes(1), () => 0),
  OMIT: spreads(makes((n) => n + 1), (n) => n),
  LIST(t, mark, frame, n, run) {
    run(frame, n);
    const ids = n ? mark.stack.splice(mark.stack.length - n, n) : [];
    const id = t.event(mark);
    const list = frame.stack[frame.stack.length - 1] as List;
    markNew(list, id);
    if (n) markOf(list).row = ids;
    mark.stack.push(id);
  },
  APPEND(_, mark, frame, n, run) {
    run(frame, n);
    const list = frame.stack[frame.stack.length - 1] as List;
    const id = mark.stack.pop()!;
    rowOf(list)[list.items.length - 1] = id;
  },
  APPEND_HOLE: still,
  APPEND_ALL(t, mark, frame, n, run) {
    const source = frame.stack[frame.stack.length - 1];
    const list = frame.stack[frame.stack.length - 2] as List;
    const before = list.items.length;
    const from = t.came.length;
    const sourceId = (mark.one = mark.stack.pop()!);
    run(frame, n);
    const isPlain = source instanceof List && t.came.length === from && list.items.length - before === source.items.length;
    const given = list.items.slice(before);
    const said = t.results(from);
    const ids = isPlain ? idsOf(t.trail, source) : said.length ? saidOneByOne(t, from, given) : null;
    const inner = t.opened(from, mark);
    const id = t.event(mark, KIND.gathered);
    t.trail.link(sourceId, ids !== null);
    t.trail.link(markOf(list).size);
    if (source instanceof Obj) t.trail.link(isPlain ? markOf(source).size : 0);
    for (const each of [...inner, ...t.came.slice(from)]) t.trail.link(each, ids !== null);
    t.came.length = from;
    const row = rowOf(list);
    for (let i = before; i < row.length; i++) row[i] = ids?.[i - before] || id;
    markOf(list).size = id;
  },
  PATTERN: spells,
  NAME_AFTER: still,

  CLASS: makes(1, 2),
  PRIVATE: makes(0),
  FIELDS: takes(1),
  OWN_FIELDS: takes(1),
  SECRET_METHOD: takes(2),
  PUT_SECRET(t, mark, frame, n, run) {
    const [, id] = mark.stack.splice(-2);
    const key = frame.stack[frame.stack.length - 2] as unknown as symbol;
    run(frame, n);
    const kept = id > mark.since ? id : t.event(mark, KIND.written);
    if (kept !== id) t.trail.link(id);
    writePlace(frame.stack[frame.stack.length - 1] as Obj, key, kept);
  },

  WALK: WALKS,
  WALK_NAMES(t, mark, frame, n, run) {
    const source = frame.stack[frame.stack.length - 1];
    const whole = source instanceof Obj ? t.whole(mark, source) : 0;
    WALKS(t, mark, frame, n, run);
    t.trail.link(whole);
  },
  WALK_ASKING: WALKS,
  STEP: walkStep,
  NEXT(t, mark, frame, n, run) {
    const { whether, inIt, kind } = next(t, mark, frame, n, () => run(frame, n));
    mark.stack.push(t.event(mark, kind));
    for (const each of inIt) t.trail.link(each);
    for (const each of whether) t.trail.link(each, true);
  },
  REMAINING(t, mark, frame, n, run) {
    const { list, at = 0 } = frame.stack[frame.stack.length - 1 - n] as unknown as Walked;
    const ids = list ? idsOf(t.trail, list).slice(at) : null;
    const { whether } = next(t, mark, frame, n, () => run(frame, n));
    const id = t.event(mark);
    for (const each of whether) t.trail.link(each);
    mark.stack.push(id);
    const made = frame.stack[frame.stack.length - 1] as List;
    markNew(made, id);
    if (ids) markOf(made).row = ids;
  },
  CLOSE: takes(1),
  CLOSE_AND_THROW(t, mark, frame, n, run) {
    const thrown = mark.stack.pop()!;
    mark.stack.pop();
    try {
      run(frame, n);
    } finally {
      t.throws(thrown);
    }
  },
  ASK: asks,
  UNPACK(t, mark, frame, n, run) {
    const from = t.came.length;
    const result = mark.stack.pop()!;
    const said = frame.stack[frame.stack.length - 1];
    const [whether, inIt] = [writersOf(t, said, 'done'), writersOf(t, said, 'value')];
    mark.one = result;
    const height = mark.stack.length;
    run(frame, n);
    const id = decide(t, mark, frame, height, [result, mark.stack[height - 1], ...whether], from);
    if (frame.stack.length === height) return;
    mark.stack.push(t.event(mark));
    for (const each of [result, ...inIt]) t.trail.link(each);
    t.trail.link(id, true);
  },
  ASK_TO_CLOSE: closes(0),
  ASK_TO_CLOSE_THROWN: closes(1),
  CHECK_CLOSED: takes(1),
  HAND_ON(t, mark, frame, n, run) {
    const { caller, isEntry } = frame;
    const from = t.came.length;
    const given = mark.stack.pop()!;
    mark.one = mark.stack[mark.stack.length - 1];
    mark.other = given;
    if (frame.wake !== 'next') t.throws(given);
    run(frame, n);
    const inner = t.opened(from, mark);
    const id = t.event(mark);
    for (const each of [mark.one, given, ...inner]) t.trail.link(each);
    t.answers(from);
    if (frame.pause) hand(t, frame, caller, isEntry, id);
    else mark.stack.push(id);
    t.throwsNothing();
  },
  HAND_ON_LATER(t, mark, frame, n, run) {
    if (frame.wake !== 'next') t.throws(mark.stack[mark.stack.length - 1]);
    ONE(t, mark, frame, n, run);
    t.trail.link(mark.stack[mark.stack.length - 2]);
    t.throwsNothing();
  },
  TAKE_LATER(t, mark, frame, n, run) {
    t.throws(mark.stack[mark.stack.length - 1]);
    const said = frame.stack[frame.stack.length - 1];
    const inIt = [...writersOf(t, said, 'value'), ...writersOf(t, said, 'done')];
    ONE(t, mark, frame, n, run);
    for (const each of inIt) t.trail.link(each);
    t.throwsNothing();
  },
};
const [ONE, BOTH] = [makes(1), makes(2)];

/** Lays down what stands in the text. */
function spells(...[t, mark, frame, n, run]: Parameters<Rule>) {
  run(frame, n);
  const id = t.event(mark, KIND.spelled);
  mark.stack.push(id);
  const value = frame.stack[frame.stack.length - 1];
  if (value instanceof Obj && !value.mark) markNew(value, id);
}
/** Makes the value into one of another kind, if it is not one already. */
function turned(...[t, mark, frame, n, run]: Parameters<Rule>) {
  const { calls: before } = frame.machine;
  const from = t.came.length;
  const value = frame.stack[frame.stack.length - 1];
  mark.one = mark.stack[mark.stack.length - 1];
  run(frame, n);
  if (frame.machine.calls === before && Object.is(value, frame.stack[frame.stack.length - 1])) return;
  const id = t.event(mark);
  t.trail.link(mark.one);
  t.answers(from);
  mark.stack[mark.stack.length - 1] = id;
}
/** `a || b` and its like: the value stays, or is dropped for another. */
function shortens(...[t, mark, frame, n, run]: Parameters<Rule>) {
  const asked = mark.stack[mark.stack.length - 1];
  run(frame, n);
  const isDropped = frame.stack.length < mark.stack.length;
  if (!isDropped) return undone(t, mark, frame, asked);
  mark.stack.length--;
  decide(t, mark, frame, mark.stack.length, [asked]);
}
function removes(isComputed: boolean): Rule {
  return (t, mark, frame, n, run) => {
    const target = frame.stack[frame.stack.length - (isComputed ? 2 : 1)];
    const key = isComputed ? simpleKey(frame.stack[frame.stack.length - 1]) : frame.code.sites[n].key;
    (isComputed ? BOTH : ONE)(t, mark, frame, n, run);
    // What is not there any more is not what the step came to.
    if (target instanceof Obj && key !== null) writePlace(target, key, partOf(t.trail, mark.stack[mark.stack.length - 1]));
  };
}
/** Private names are kept like any other. */
function secretly(isWritten: boolean): Rule {
  return (t, mark, frame, n, run) => {
    const size = isWritten ? 3 : 2;
    const from = t.came.length;
    const target = frame.stack[frame.stack.length - size];
    const key = frame.stack[frame.stack.length - size + 1] as unknown as symbol;
    const [targetId, , valueId = 0] = mark.stack.slice(-size);
    mark.one = targetId;
    mark.other = valueId;
    const found: number[] = [];
    if (!isWritten && target instanceof Obj) eachWriter(target, key, (id) => found.push(id));
    run(frame, n);
    mark.stack.length -= size;
    const id = t.event(mark, isWritten ? KIND.written : KIND.read);
    for (const each of isWritten ? [valueId] : found) t.trail.link(each);
    t.trail.link(targetId, true);
    t.answers(from);
    mark.stack.push(id);
    if (isWritten && target instanceof Obj) writePlace(target, key, id);
  };
}
/** An iterator is asked for something that may have to be waited for. It stays where it is. */
function asks(...[t, mark, frame, n, run]: Parameters<Rule>) {
  const from = t.came.length;
  mark.one = mark.stack[mark.stack.length - 1];
  run(frame, n);
  const id = t.event(mark);
  t.trail.link(mark.one);
  t.answers(from);
  mark.stack.push(id);
  const value = frame.stack[frame.stack.length - 1];
  if (value instanceof Obj && !value.mark) markNew(value, id);
}
function closes(above: number): Rule {
  return (t, mark, frame, n, run) => {
    const from = t.came.length;
    const [walk] = mark.stack.splice(mark.stack.length - 1 - above, 1);
    mark.one = walk;
    const height = mark.stack.length;
    run(frame, n);
    decide(t, mark, frame, height, [walk], from);
    if (frame.stack.length === height) return;
    mark.stack.push(t.event(mark));
    t.trail.link(walk);
  };
}

/** By the number of the step. */
export const RULES: readonly Rule[] = (Object.keys(NUMBER_OF) as Step[]).map((name) => BY_NAME[name]);
