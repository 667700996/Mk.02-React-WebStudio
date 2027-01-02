/**
 * # Following a run
 *
 * While a program runs, somebody walks behind it and writes down what became of every value. The run itself is not touched. The machine
 * takes the same steps and comes to the same values, whether it is followed or not.
 */

import type { Machine } from '../machine/frame.ts';
import { Ledger } from './ledger.ts';
import { libraryOf } from './library.ts';
import { RULES } from './rules.ts';
import { createTrail } from './trail.ts';

export { shadowOf } from './ledger.ts';

export class Tracer extends Ledger {
  constructor(machine: Machine, trail = createTrail()) {
    super(machine, RULES, libraryOf(machine), trail);
  }
}
