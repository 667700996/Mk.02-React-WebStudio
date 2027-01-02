/**
 * # Where a chip is put together
 *
 * All chips of a text are built with the same tools: one row of gates, one list of what is remembered, one of what is claimed. Each gate
 * is told which words asked for it. A text can ask for more than there is room or time for, as when a chip puts itself into itself twice,
 * so the steps are counted here, and the gates too.
 */

import type { Word } from '../../decide/sat/words.ts';
import { TextError, type Span } from '../../ground/text/reading.ts';
import { createBuilder, LOW, type Claim, type Named, type Register, type Site, type Wire } from '../logic/circuit.ts';
import type { Scope } from './names.ts';
import { type Chip, type Program } from './syntax.ts';

/** More is most likely a text that is caught in itself. */
const MOST_STEPS = 400_000;
const MOST_NODES = 100_000;
/** How often a gate may be asked for, as most of what is asked for can turn out to be there already, or to need none. */
const MOST_CALLS = 5_000_000;

export type Workshop = ReturnType<typeof openWorkshop>;

export function openWorkshop(program: Program) {
  let here: Span = { at: 0, end: 0 };
  let steps = 0;
  const weary = () => {
    throw new TextError('It would take too long to build this. Are there loops within loops, or does a chip put itself into itself twice?', here);
  };
  const builder = createBuilder({
    most: MOST_NODES,
    calls: MOST_CALLS,
    full() {
      throw new TextError(`With this the chip has more than ${MOST_NODES.toLocaleString('en-US')} gates, which is more than this page can look into.`, here);
    },
    weary,
  });
  const chips = new Map<string, Chip>();
  for (const chip of program.chips) {
    if (chips.has(chip.name)) throw new TextError(`There are two chips called ${chip.name}.`, chip);
    chips.set(chip.name, chip);
  }
  const wires: Named[] = [];
  const registers: Register[] = [];
  const claims: Claim[] = [];
  const sites: Site[] = [];
  const siteOf = new Map<string, number>();
  const top: Scope = { names: new Map(), outer: null };
  /** How many chips were put to each place, as two of a kind need two names. */
  const placed = new Map<string, number>();
  const delayed = new Map<string, Word>();

  function remember(name: string, width: number, start: bigint) {
    const bits = Array.from({ length: width }, () => builder.register());
    const register: Register = { name, bits, next: bits, start };
    registers.push(register);
    return register;
  }

  /** What these wires were one tick ago, and zero at the first. Asked for twice, it is remembered once. */
  function before(now: Word, name: string, start = 0n): Word {
    const key = `${start}:${now}`;
    if (!delayed.has(key)) {
      const register = remember(name, now.length, start);
      register.next = now;
      delayed.set(key, register.bits);
    }
    return delayed.get(key)!;
  }

  /** One more thing that is done to build this. */
  function count(span: Span) {
    here = span;
    if (++steps > MOST_STEPS) weary();
  }

  return {
    /** Where in the text the building has come to. */
    place: () => here,
    count,
    logic: builder.logic, input: builder.input, nodes: builder.nodes,
    chips, top, wires, registers, claims, sites, remember, before,
    first: (): Wire => before([LOW], 'first', 1n)[0],
    placeOf(path: string) {
      const times = (placed.get(path) ?? 0) + 1;
      placed.set(path, times);
      return times === 1 ? path : `${path} ${times}`;
    },
    site: () => builder.here.site,
    /** What is built inside belongs to this part of the text. */
    within<T>(span: Span, path: string, make: () => T): T {
      const [outer, site] = [here, builder.here.site];
      count(span);
      const key = `${span.at},${span.end},${path}`;
      if (!siteOf.has(key)) siteOf.set(key, sites.push({ at: span.at, end: span.end, path }) - 1);
      builder.here.site = siteOf.get(key)!;
      const made = make();
      builder.here.site = site;
      here = outer;
      return made;
    },
  };
}
