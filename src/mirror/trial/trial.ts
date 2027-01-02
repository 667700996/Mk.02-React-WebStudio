/**
 * # A test, run where it can be watched
 *
 * One test of this repository is run by the machine, with all the files that it needs, just as they were written. One of these files is
 * watched, and every value in it is written down. What is run is the real thing: the same source, and the same test that has to pass before
 * anything is published.
 *
 * It is given a number of steps and does not get more, so nothing that happens in it can hold up the page. Chance and the clock are those of
 * the machine, which are the same every time. So whoever wants to see more runs it again from the beginning and lets the known part pass.
 */

import { createMachine } from '../machine/builtins/all.ts';
import type { Change } from '../machine/compile/guest.ts';
import { OutOfSteps, Thrown, type Follower, type Frame, type Machine } from '../machine/frame.ts';
import { createProgram } from '../machine/program.ts';
import { Obj, type Value } from '../machine/values.ts';
import { AROUND } from '../world/standIns.ts';
import { createRecord, Full, type Recorded } from './record.ts';
import { shown } from './shown.ts';

/** A file, and what is meant by the names of the modules in it. */
export type Piece = { text: string; needs: Record<string, string>; /** Of the page that shows it, if there is one. */ slug?: string };
export type Choice = { /** The file of the test. */ test: string; name: string; /** The file to watch. */ path: string };

/** How it went: it came to its end, it failed, or it was still at work when its steps or the room for notes were used up. */
export type Outcome = { state: 'passed' | 'failed' | 'going'; words: string; steps: number };

/** So much is written on the way that it is not worth reading. */
const QUIET = ['log', 'warn', 'error', 'info'];

/** When a value is asked for by itself, so much of it is told. */
const ALL = { letters: 4000, levels: 5 };

export type Company = {
  /** Somebody who goes along, and may want to know where each value is from. */
  follow?: (machine: Machine) => Follower;
  /** What may take the place of a value in the file that is watched, and whether it is to, each time that this could be. */
  change?: Change & { isNow: (frame: Frame) => boolean };
  /** Whether to watch every file, as is done for somebody who follows the run. */
  isEverywhere?: boolean;
};

/** `watch` hears of every value in the file, in the order in which they come. */
export function drive(pieces: ReadonlyMap<string, Piece>, { test, name, path }: Choice, steps: number, watch: NonNullable<Machine['watcher']>, { follow, change, isEverywhere = follow !== undefined }: Company = {}): Outcome {
  const machine = createMachine(steps);
  const { globals } = machine;
  let outcome: Outcome | null = null;
  const end = (state: Outcome['state'], words = '') => (outcome ??= { state, words, steps: 0 });

  globals.put('chosen', name);
  machine.equip(globals, {
    report: [2, (_, __, [, failure]) => {
      const thrown = failure instanceof Obj ? failure.own('thrown')?.value : undefined;
      end(failure === null ? 'passed' : 'failed', failure === null ? '' : tell(thrown as Value));
      return undefined;
    }],
  });
  const process = machine.object();
  const env = machine.object();
  process.put('env', env);
  // A failure is told at once. To look for a simpler one would take more steps than there are.
  env.put('PROPERTY_SHRINK', '0');
  const console = machine.object();
  for (const each of QUIET) machine.equip(console, { [each]: [0, () => undefined] });
  globals.put('process', process);
  globals.put('console', console);

  globals.put('navigator', machine.object());
  machine.equip(globals, { setImmediate: [1, (_, __, [job]) => machine.jobs.later(0, () => void machine.call(job, undefined, []))] });

  const program = createProgram(machine, {
    resolve: (wanted, from) => pieces.get(from)?.needs[wanted] ?? machine.fail('Error', `${wanted} is not one of the files of this site`),
    read: (wanted) => pieces.get(wanted)!.text,
    isWatched: (wanted) => wanted === path || isEverywhere,
    changeIn: (wanted) => (wanted === path && change ? change : null),
  });
  machine.watcher = watch;
  machine.changer = change?.isNow ?? null;
  if (follow) machine.follower = follow(machine);
  try {
    const around = program.start(AROUND);
    for (const key of around.keys()) globals.put(key, around.get(machine, key));
    program.start(test);
  } catch (error) {
    if (error instanceof Thrown) end('failed', tell(error.value));
    else if (error instanceof OutOfSteps || error instanceof Full) end('going');
    else throw error;
  }
  const { state, words } = outcome ?? end('failed', 'It waits for something that never comes');
  return { state, words, steps: steps - Math.max(0, machine.steps) };
}

/** `before`: how many moments to let pass. */
export function runTrial(pieces: ReadonlyMap<string, Piece>, choice: Choice, steps: number, before = 0): { outcome: Outcome; record: Recorded | null } {
  let record: Recorded | null = null;
  const outcome = drive(pieces, choice, steps, (frame, place, value) => {
    record ??= createRecord(frame.code.file.source, frame.code.file.spans, before);
    record.note(frame, place, value);
  });
  return { outcome, record };
}

/** All of the value at a moment. Only its beginning was written down, so the same run is gone through once more, up to there. */
export function valueAt(pieces: ReadonlyMap<string, Piece>, choice: Choice, steps: number, moment: number): string {
  let [seen, words] = [0, ''];
  drive(pieces, choice, steps, (_, __, value) => {
    if (seen++ < moment) return;
    words = shown(value, ALL.letters, ALL.levels);
    throw new Full('It was found');
  });
  return words;
}

const tell = (thrown: Value) => shown(thrown, 200);
