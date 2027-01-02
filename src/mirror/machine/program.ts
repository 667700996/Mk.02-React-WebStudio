/**
 * # Modules that belong together
 *
 * A module names what it needs and what it gives away. What is given away is not a value but the variable itself: if the module changes it
 * later, everybody sees the change. So every such variable gets its cell before anything runs, and the modules that import it get the same
 * cell. Then each module runs once, after those that it needs.
 */

import { SourceError } from '../language/lexer.ts';
import type { Change } from './compile/guest.ts';
import { compileModule, type ModuleCode } from './compile/module.ts';
import { toText } from './convert.ts';
import { attempt, endsOf, newPromise, pledgeOf } from './jobs.ts';
import { Frame, type FunctionCode, type Machine } from './frame.ts';
import { startWaiting } from './sleepers.ts';
import { UNSET } from './steps/variables.ts';
import { ACCESSOR, Cell, ENUMERABLE, Func, Obj, OPEN, type Value } from './values.ts';

export type Library = {
  /** Which module is meant by a name in another. */
  resolve(name: string, from: string): string;
  /** Its text, or the values of one that is not written in this language. */
  read(path: string): string | Record<string, Value>;
  /** Whether its expressions are to tell what they come to. */
  isWatched?(path: string): boolean;
  /** What may take the place of a value in it. */
  changeIn?(path: string): Change | null;
};

/** Every function begins without anything that one of another machine has found out about its objects, or has made, such as the texts of a template. */
const renewed = (code: FunctionCode): FunctionCode => ({
  ...code,
  constants: [...code.constants],
  sites: code.sites.map(({ key }) => ({ key, shape: null, place: 0, holder: null, holderShape: null })),
  codes: code.codes.map(renewed),
});
/** What was compiled before, by path. Whoever runs one test after another needs most files again. */
const compiled = new Map<string, ModuleCode>();
function compile(path: string, text: string, isWatched: boolean, change: Change | null): ModuleCode {
  // Hardly anybody asks for the same change twice.
  if (change) return compileModule(path, text, isWatched, change);
  const name = `${path}${isWatched ? ', watched' : ''}`;
  const known = compiled.get(name);
  const made = known?.file.source === text ? known : compileModule(path, text, isWatched);
  compiled.set(name, made);
  return { ...made, code: renewed(made.code) };
}

type Linked = { path: string; cells: Map<string, Cell>; code: ModuleCode | null; needs: Linked[]; slots: (Value | Cell)[]; isDone: boolean; everything: Obj | null };

export function createProgram(machine: Machine, library: Library) {
  const modules = new Map<string, Linked>();

  function load(path: string, given?: string): Linked {
    const known = modules.get(path);
    if (known) return known;
    const text = given ?? library.read(path);
    const linked: Linked = { path, cells: new Map(), code: null, needs: [], slots: [], isDone: false, everything: null };
    modules.set(path, linked);
    if (typeof text !== 'string') {
      for (const [name, value] of Object.entries(text)) linked.cells.set(name, new Cell(value));
      linked.isDone = true;
      return linked;
    }
    const code = (linked.code = compile(path, text, library.isWatched?.(path) ?? false, library.changeIn?.(path) ?? null));
    linked.slots = new Array(code.code.slots).fill(undefined);
    for (const [name, each] of code.exports) {
      if (!('slot' in each)) continue;
      // Two names may be given to one variable.
      const cell = (linked.slots[each.slot] as Cell | undefined) ?? new Cell(each.kind === 'var' ? undefined : UNSET);
      linked.slots[each.slot] = cell;
      linked.cells.set(name, cell);
    }
    linked.needs = code.needs.map((name) => load(library.resolve(name, path)));
    return linked;
  }

  const other = (one: Linked, name: string) => load(library.resolve(name, one.path));

  /** The cell behind a name that a module gives away, however often it was handed on. */
  function find(one: Linked, name: string, seen = new Set<string>()): Cell | null {
    const own = one.cells.get(name);
    if (own) return own;
    const mark = `${one.path} ${name}`;
    if (seen.has(mark) || !one.code) return null;
    seen.add(mark);
    const handed = one.code.exports.get(name);
    let found: Cell | null = null;
    if (handed && 'from' in handed) {
      const from = other(one, handed.from);
      found = handed.name === null ? new Cell(whole(from)) : find(from, handed.name, seen);
    } else if (name !== 'default') for (const from of one.code.handsOn) found ??= find(other(one, from), name, seen);
    if (found) one.cells.set(name, found);
    return found;
  }

  function namesOf(one: Linked, seen = new Set<Linked>()): Set<string> {
    if (seen.has(one)) return new Set();
    seen.add(one);
    const names = new Set(one.code ? one.code.exports.keys() : one.cells.keys());
    for (const from of one.code?.handsOn ?? []) for (const name of namesOf(other(one, from), seen)) if (name !== 'default') names.add(name);
    return names;
  }

  /** Everything that a module gives away as one object, as `import * as` wants it. */
  function whole(one: Linked): Obj {
    if (one.everything) return one.everything;
    const made = (one.everything = new Obj(null, 'Module'));
    for (const name of [...namesOf(one)].sort()) {
      const cell = find(one, name);
      if (!cell) continue;
      const get = machine.native(name, 0, () => (cell.value === UNSET ? machine.fail('ReferenceError', `Cannot access '${name}' before initialization`) : cell.value));
      made.define(name, { value: machine.accessor(get), flags: ENUMERABLE | ACCESSOR, has: OPEN | ACCESSOR });
    }
    made.isOpen = false;
    return made;
  }

  function link(one: Linked, seen = new Set<Linked>()) {
    if (seen.has(one) || !one.code) return;
    seen.add(one);
    for (const { variable, from, name } of one.code.imports) {
      const source = other(one, from);
      const cell = name === null ? new Cell(whole(source)) : find(source, name);
      if (!cell) machine.fail('SyntaxError', `The requested module '${from}' does not provide an export named '${name}'`);
      one.slots[variable.slot] = cell;
    }
    for (const need of one.needs) link(need, seen);
  }

  /** Runs a module after those that it needs. `goOn`: does what was put off meanwhile, so that it may wait for something. */
  function run(one: Linked, goOn: () => void): void {
    if (one.isDone) return;
    one.isDone = true;
    for (const need of one.needs) run(need, goOn);
    const { code } = one.code!;
    const callee = new Func(machine.realm.function, code, [], null);
    const frame = new Frame(machine, code, [], { self: undefined, target: undefined, args: [], callee }, [], true, false);
    one.slots.forEach((slot, i) => {
      if (slot) frame.slots[i] = slot;
    });
    const pledge = pledgeOf(startWaiting(machine, frame))!;
    goOn();
    if (pledge.state === 'broken') machine.throw(pledge.value);
    if (pledge.state === 'pending') machine.fail('Error', `${one.path} waits for something that never comes`);
  }

  function bring(path: string, goOn: () => void): Obj {
    const one = load(path);
    link(one);
    run(one, goOn);
    return whole(one);
  }
  // The program is in the middle of something, so what is put off stays so, and this module must not wait at its outermost level.
  machine.bring = (name, from) => {
    const promise = newPromise(machine);
    const ends = endsOf(machine, promise);
    machine.jobs.add(() => {
      const given = attempt(() => bring(library.resolve(toText(machine, name), from), () => {}), ends.reject);
      if (given) ends.resolve(given.value);
    });
    return promise;
  };

  let written = 0;
  machine.evaluate = (text) => {
    const path = `a text, the ${++written}.`;
    try {
      load(path, text);
    } catch (error) {
      if (error instanceof SourceError) return machine.fail('SyntaxError', error.message);
      throw error;
    }
    return bring(path, () => {}).get(machine, 'default');
  };

  return {
    /** Runs a module and everything it needs, and gives out what it gives away. */
    start: (path: string) => bring(path, machine.jobs.run),
  };
}
