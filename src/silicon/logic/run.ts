/**
 * # A chip on the bench
 *
 * Numbers go in at every tick, and all that happens is kept: any wire can be looked at afterwards, at any tick, and asked for its
 * reasons. If an input is changed, the chip runs again from the start. Even for a thousand ticks that takes less time than one picture on
 * the screen.
 */

import { type Circuit, type Wire } from './circuit.ts';
import { keeping } from './feed.ts';
import { createSimulator, type Film } from './simulate.ts';
import { createInquest, type Cause, type History } from './why.ts';

export type Row = { name: string; kind: 'input' | 'register' | 'output'; bits: readonly Wire[] };
/** What an answer rests on: the inputs that had to be as they were, bit by bit, and how many there were in all. */
export type Grounds = { story: Cause[]; needed: number; given: number };

export function createRun(circuit: Circuit, film: Film) {
  const simulator = createSimulator(circuit);
  const { explain } = createInquest(circuit);
  /** For how many ticks what goes in keeps to what is assumed. After that no claim is about it any more. */
  let kept = 0;
  const history: History = film.map((numbers, tick) => {
    circuit.inputs.forEach((input, i) => simulator.put(input, numbers[i] ?? 0n));
    simulator.settle();
    if (kept === tick && keeping(circuit, simulator, 1)) kept += 1;
    const now = Uint8Array.from(simulator.now, (lanes) => lanes & 1);
    simulator.tick();
    return now;
  });
  const holds = (tick: number, wire: Wire) => (history[tick][wire >> 1] ^ (wire & 1)) === 1;
  const inputs = new Set(circuit.inputs.flatMap(({ bits }) => bits.map((bit) => bit >> 1)));
  return {
    film,
    kept,
    history,
    holds,
    number: (tick: number, bits: readonly Wire[]) => bits.reduce((sum, bit, i) => (holds(tick, bit) ? sum | (1n << BigInt(i)) : sum), 0n),
    why(tick: number, wires: readonly Wire[]): Grounds {
      const story = explain(history, tick, wires);
      return { story, needed: story.filter(({ node }) => inputs.has(node)).length, given: inputs.size * (tick + 1) };
    },
  };
}
export type Run = ReturnType<typeof createRun>;

/** What is worth a line of its own: all that goes in, is remembered or comes out. An output that only repeats a register is that register. */
export function rowsOf({ inputs, registers, outputs }: Circuit): Row[] {
  const seen = new Set(registers.map(({ bits }) => String(bits)));
  return [
    ...inputs.map(({ name, bits }): Row => ({ name, kind: 'input', bits })),
    ...registers.map(({ name, bits }): Row => ({ name, kind: 'register', bits })),
    ...outputs.filter(({ bits }) => !seen.has(String(bits))).map(({ name, bits }): Row => ({ name, kind: 'output', bits })),
  ];
}
