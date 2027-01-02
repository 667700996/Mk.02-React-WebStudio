/** A run in which some numbers are replaced by others the moment they are made, to see what comes of it. */

import assert from 'node:assert/strict';
import { createMachine } from '../../src/mirror/machine/builtins/all.ts';
import { Thrown, type Frame } from '../../src/mirror/machine/frame.ts';
import { createProgram } from '../../src/mirror/machine/program.ts';
import { NUMBER_OF } from '../../src/mirror/machine/steps.ts';
import { Obj, type Value } from '../../src/mirror/machine/values.ts';
import { handedFrom } from '../../src/mirror/why/reasons.ts';
import { shadowOf, Tracer } from '../../src/mirror/why/tracer.ts';
import { KIND } from '../../src/mirror/why/trail.ts';

/** These can be turned round. */
const QUESTIONS = new Set((['LESS', 'LESS_OR_SAME', 'MORE', 'MORE_OR_SAME', 'SAME', 'NOT_SAME', 'NOT'] as const).map((step) => NUMBER_OF[step]));
const ARITHMETIC = new Set((['ADD', 'SUBTRACT', 'MULTIPLY', 'BIT_XOR', 'NEGATE', 'UP', 'DOWN', 'CONSTANT'] as const).map((step) => NUMBER_OF[step]));

/** Runs a program and hears what it logs, with the events behind it. `change`: may put another number, or answer, in the place of one that is just made. */
export function follow(text: string, change: (id: number, value: number | boolean) => number | boolean = (_, value) => value) {
  const machine = createMachine(2e6);
  const told: { ids: number[]; values: Value[] }[] = [];
  const changed: number[] = [];
  /** What the events came to, as far as it lay on the stack. */
  const known = new Map<number, Value>();
  /** The code of an event, with a little of what stands around it. */
  const codeOf = (id: number) => {
    const found = tracer.placeOf(tracer.trail.placeOf(id));
    if (!found) return 'no step of the program';
    const { code, step } = found;
    const [at, end] = [code.places[step * 2], code.places[step * 2 + 1]];
    return `${code.file.source.slice(Math.max(0, at - 60), at)}«${code.file.source.slice(at, end)}»${code.file.source.slice(end, end + 60)}`;
  };
  // Whoever wants something to stay as it is calls `begin` after it.
  let hasBegun = !/^begin\(\);$/m.test(text);
  class Meddler extends Tracer {
    override step(frame: Frame, pc: number) {
      const before = this.trail.next;
      super.step(frame, pc);
      const id = shadowOf(frame).stack.at(-1)!;
      const value = frame.stack.at(-1);
      // A class and what stands behind what it makes are one event.
      if (machine.top === frame && id >= before && shadowOf(frame).stack.indexOf(id) === frame.stack.length - 1) known.set(id, value);
      if (!hasBegun || machine.top !== frame || id < before || !((typeof value === 'number' && ARITHMETIC.has(frame.words[pc])) || (typeof value === 'boolean' && QUESTIONS.has(frame.words[pc])))) return;
      const other = change(id, value);
      if (other === value) return;
      changed.push(id);
      frame.stack[frame.stack.length - 1] = other;
    }
  }
  const tracer = (machine.follower = new Meddler(machine));
  machine.globals.put('log', machine.native('log', 1, (_, __, values) => {
    told.push({ ids: [...tracer.asked!.ids], values });
    return undefined;
  }));
  machine.globals.put('begin', machine.native('begin', 0, () => void (hasBegun = true) as undefined));
  try {
    createProgram(machine, { resolve: (name) => name, read: () => text }).start('main');
  } catch (error) {
    if (!(error instanceof Thrown)) throw error;
  }
  return { told, changed, tracer: tracer as Tracer, trail: tracer.trail, known, codeOf };
}

/** Everything that is behind some events. `withDecisions`: also why they came to be at all. */
export function behind(trail: Tracer['trail'], ids: Iterable<number>, all = new Set<number>(), withDecisions = false) {
  const waiting = [...ids];
  while (waiting.length) {
    const id = waiting.pop()!;
    if (all.has(id)) continue;
    const event = trail.get(id);
    if (!event) continue;
    all.add(id);
    waiting.push(...event.from, ...event.by);
    if (withDecisions) waiting.push(event.under);
  }
  return all;
}

/** What decided on the way through the program, where something was looked up, and what was thrown. */
export const wayOf = (trail: Tracer['trail']) => {
  const ids: number[] = [];
  for (let id = 1; id < trail.next; id++) {
    const event = trail.get(id)!;
    if (event.kind === KIND.decided || event.kind === KIND.thrown || event.kind === KIND.failed) ids.push(id);
    ids.push(...event.by);
  }
  return ids;
};

/** Whoever only hands a value on has the same one that was worked out before. */
function handedOn({ trail, known, codeOf }: ReturnType<typeof follow>) {
  for (const [id, value] of known) {
    let event = trail.get(id)!;
    // A decision is handed on to where its ways come together, and is no value itself.
    for (let before = handedFrom(trail, event); before; before = handedFrom(trail, event)) {
      event = before;
      if (!known.has(event.id)) continue;
      assert.ok(Object.is(known.get(event.id), value), `${String(value)} is said to be from ${codeOf(event.id)}, but it was handed on by ${codeOf(id)}`);
      break;
    }
  }
}

/** What is put in place of a number to see whether anything depends on it. Some of them go another way at a comparison. */
const OTHERS: readonly ((value: number) => number)[] = [(value) => value + 1, (value) => value - 1, (value) => value + 7, (value) => -value - 20];

/**
 * The other way round: each number that a value is said to be made from has to matter. In place of it some other number has to change what
 * is logged. This only holds for programs in which nothing is worked out in vain.
 */
export function matters(text: string) {
  const first = follow(text);
  const { trail, known } = first;
  const numbers = new Set<number>();
  follow(text, (id, value) => (numbers.add(id), value));
  first.told.forEach(({ ids, values }, line) => {
    const made = new Set<number>();
    for (const waiting = [...ids]; waiting.length; ) {
      const id = waiting.pop()!;
      if (made.has(id)) continue;
      made.add(id);
      waiting.push(...(trail.get(id)?.from ?? []));
    }
    for (const mine of made) {
      if (!numbers.has(mine) || typeof known.get(mine) !== 'number') continue;
      const isMoved = OTHERS.some((other) => {
        const again = follow(text, (id, value) => (id === mine && typeof value === 'number' ? other(value) : value)).told[line];
        return !again || again.values.some((each, i) => !Object.is(each, values[i]));
      });
      assert.ok(isMoved, `${first.codeOf(mine)} is named as a reason for what is logged as number ${line + 1}, and yet nothing depends on it:\n${text}`);
    }
  });
}

/** So many numbers of each program are replaced, one after the other. */
const TRIED = 12;

/**
 * Whatever a program logs has to stay what it was if a number is replaced that is not named among its reasons. Nothing is said if the program
 * goes another way with it, since a built-in function may refuse a number that nobody would have thought of as a decision.
 */
export function unmoved(text: string) {
  const first = follow(text);
  const { told, trail, codeOf } = first;
  handedOn(first);
  const way = behind(trail, wayOf(trail));
  const reasons = told.map(({ ids }) => behind(trail, ids));
  const made: number[] = [];
  follow(text, (id, value) => {
    if (!way.has(id) && typeof value === 'number') made.push(id);
    return value;
  });
  for (let i = 0; i < TRIED && i < made.length; i++) {
    const mine = made[Math.floor((i * made.length) / Math.min(TRIED, made.length))];
    const again = follow(text, (id, value) => (id === mine ? Number(value) + 1 : value));
    if (again.trail.next !== trail.next || again.told.length !== told.length) continue;
    told.forEach(({ values }, line) => {
      if (reasons[line].has(mine)) return;
      const simple = (all: readonly Value[]) => all.map((value) => (value instanceof Obj ? 'object' : value));
      assert.deepEqual(simple(again.told[line].values), simple(values), `This is not named as a reason, and yet it changes what is logged as number ${line + 1}: ${codeOf(mine)}`);
    });
  }
}
