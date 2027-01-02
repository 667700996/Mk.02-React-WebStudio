/** The same text run by the machine of this site and by the engine that runs these tests. What both of them log has to be the same. */

import assert from 'node:assert/strict';
import { createContext, runInContext } from 'node:vm';
import { createMachine } from '../../src/mirror/machine/builtins/all.ts';
import type { Change } from '../../src/mirror/machine/compile/guest.ts';
import { Thrown, type Frame, type Machine } from '../../src/mirror/machine/frame.ts';
import { NUMBER_OF } from '../../src/mirror/machine/steps.ts';
import { createProgram } from '../../src/mirror/machine/program.ts';
import { shadowOf, Tracer } from '../../src/mirror/why/tracer.ts';
import { unmoved } from './meddling.ts';

/** A simple value as a text that hides nothing. What an object holds is for the program to say. */
const shown = (value: unknown) => (typeof value === 'object' && value ? 'object' : typeof value === 'function' ? 'function'
  : typeof value === 'bigint' ? `${value}n` : Object.is(value, -0) ? '-0' : typeof value === 'string' ? JSON.stringify(value) : String(value));

/** For the program: shows a value with all that is in it, and says what was thrown. */
export const TOOLS = `
const show = (value, seen = []) => {
  if (typeof value === 'bigint') return value + 'n';
  if (typeof value === 'symbol') return 'symbol';
  if (typeof value === 'string') return '"' + value + '"';
  if (typeof value === 'function') return 'function ' + value.name + '/' + value.length;
  if (typeof value !== 'object' || value === null) return Object.is(value, -0) ? '-0' : value + '';
  if (seen.includes(value)) return 'again';
  const inside = [...seen, value];
  if (value instanceof Error) return value.name + (value.cause === undefined ? '' : ' because of ' + show(value.cause, inside));
  const parts = [];
  for (const key of Reflect.ownKeys(value)) {
    const own = Object.getOwnPropertyDescriptor(value, key);
    if (own.enumerable) parts.push((typeof key === 'symbol' ? 'symbol' : key) + ': ' + ('value' in own ? show(own.value, inside) : 'asked'));
  }
  if (value instanceof Map) parts.push('map ' + show([...value], inside));
  if (value instanceof Set) parts.push('set ' + show([...value], inside));
  return Array.isArray(value) ? '[' + value.length + '| ' + parts.join(', ') + ']' : '{' + parts.join(', ') + '}';
};
const tell = (...values) => log(...values.map((value) => show(value)));
const attempt = (run) => { try { tell(run()); } catch (error) { log('thrown', show(error)); } };
`;

const ENDED = 'ended by something thrown';

/** One who follows a run keeps an event for every value. After each step there have to be as many of them as there are values. */
class Careful extends Tracer {
  override step(frame: Frame, pc: number) {
    const { isEntry } = frame;
    super.step(frame, pc);
    const { top } = this.machine;
    // Whoever was entered from a built-in function gives back to a frame that is still in the middle of its own step.
    if (!top || (top !== frame && isEntry)) return;
    const { stack, tries } = shadowOf(top);
    assert.ok(stack.length === top.stack.length && tries.length === top.handlers.length && !stack.includes(undefined as unknown as number), `${Object.keys(NUMBER_OF)[frame.words[pc]]} in ${frame.code.name}`);
  }
}

/** `prepare`: may set somebody beside the machine, and then says what may take the place of a value. */
export function inMachine(text: string, steps: number, prepare: (machine: Machine) => Change | null = () => null): string[] {
  const machine = createMachine(steps);
  const change = prepare(machine);
  const lines: string[] = [];
  machine.globals.put('log', machine.native('log', 0, (_, __, args) => void lines.push(args.map(shown).join(' '))));
  try {
    createProgram(machine, { resolve: (name) => name, read: () => TOOLS + text, isWatched: () => change !== null, changeIn: () => change }).start('main');
  } catch (error) {
    if (!(error instanceof Thrown)) throw error;
    lines.push(ENDED);
  }
  return lines;
}
/** Its clock jumps as that of the machine does, so that nobody has to wait for either. */
const CLOCK = `
const timers = [];
const setTimeout = (job, wait = 0, ...args) => { timers.push({ at: now + Math.max(1, wait), order: timers.length, job: () => job(...args) }); return timers.length; };
const queueMicrotask = (job) => void Promise.resolve().then(job);
const clearTimeout = (number) => { if (timers[number - 1]) timers[number - 1].job = null; };
let now = 0;
const tick = () => {
  const next = timers.filter(({ job }) => job).sort((a, b) => a.at - b.at || a.order - b.order)[0];
  if (!next) return false;
  const { job } = next;
  [now, next.job] = [next.at, null];
  job();
  return true;
};
`;
export function inHost(text: string): string[] {
  const lines: string[] = [];
  // In a context of this kind everything that waits only for what is there already is done before the call comes back.
  const world = createContext({ log: (...args: unknown[]) => void lines.push(args.map(shown).join(' ')) }, { microtaskMode: 'afterEvaluate' });
  runInContext(`'use strict'; ${CLOCK}`, world);
  runInContext(`let isEnded = false; (async () => { 'use strict'; ${TOOLS}${text}\n})().catch(() => { isEnded = true; });`, world);
  while (runInContext('tick()', world));
  return runInContext('isEnded', world) ? [...lines, ENDED] : lines;
}

/** The program may wait with `await`, and is over when nothing is left to be done. */
export function agree(text: string, steps = 3_000_000) {
  const lines = inHost(text);
  assert.deepEqual(inMachine(text, steps), lines);
  const follow = (machine: Machine) => {
    machine.follower = new Careful(machine);
    return null;
  };
  assert.deepEqual(inMachine(text, steps, follow), lines, 'It was followed, and came out differently');
  unmoved(TOOLS + text);
}
