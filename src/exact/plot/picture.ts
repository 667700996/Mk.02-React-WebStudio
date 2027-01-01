/**
 * # The picture
 *
 * Begins with large squares. Where nothing can be, one look is enough for thousands of pixels, and only what lies near the line is cut
 * further, down to single pixels. So the picture is there at once, coarse, and sharpens where it has to.
 *
 * What one machine leaves open goes to the next, which is slower and sees more. If a few pixels tried in advance show that a machine is
 * lost in this window, because too much cancels out, it is not asked at all.
 *
 * Some formulas are beyond all of them: that `sin(x)² + cos(x)² = 1` holds everywhere is no matter of bounds, however close. If the last
 * machine is lost too, two pixels of each square are tried before it is cut, and if both stay open, so does the square. Otherwise
 * millions of pixels would be cut to pieces for nothing.
 */

import { mulberry32 } from '../../lib/property.ts';
import { createFloats } from './floats.ts';
import { isWithinFloats } from './frames.ts';
import type { Frame, Machine } from './machine.ts';
import { createSettler, OPEN, type Block, type Settler } from './settle.ts';
import type { Tape } from './tape.ts';
import { createWholes } from './wholes.ts';

/** Pixels on a side of the squares to begin with. */
const LARGEST = 64;
/** Boxes that a pixel may be cut into: at first by everybody, then by the quickest machine and by the others, and where there is little hope. */
const GLANCE = 5;
const QUICK = 85;
const PATIENT = 341;
const SAMPLE = 21;
/** Bits that the slow machine keeps to spare, and where that is not enough. */
const SPARE = [48, 160];

/** The machines that are of use for a window, the quickest first. */
export function machinesFor(tape: Tape, frame: Frame): Machine[] {
  const machines = [...(isWithinFloats(frame) ? [createFloats(tape, frame)] : []), ...SPARE.map((spare) => createWholes(tape, frame, spare))];
  while (machines.length > 1 && isLost(machines[0], frame)) machines.shift();
  return machines;
}

/** Whether more could be found out: there may be a point, or there is one and perhaps nothing else. */
const isUnsettled = ({ verdict, perhapsAll }: Block) => verdict === OPEN || !!perhapsAll;

/** Whether a machine leaves a good part of some pixels open, spread evenly over the window. */
function isLost(machine: Machine, { width, height }: Frame): boolean {
  const { pixel } = createSettler(machine);
  let unsettled = 0;
  // Steps of the golden section never fall into rows.
  for (let i = 0; i < 48; i++) if (isUnsettled(pixel(Math.floor(((i * 0.618034) % 1) * width), Math.floor(((i + 0.5) / 48) * height), GLANCE))) unsettled += 1;
  return unsettled > 12;
}

/** Whether a square shows nothing in the two pixels that are tried, a third of the way in from two corners. */
const isBeyond = ({ pixel }: Settler, { width, height }: Frame, x: number, y: number, size: number) =>
  [1, 2].every((third) => isUnsettled(pixel(x + Math.floor((Math.min(size, width - x) * third) / 3), y + Math.floor((Math.min(size, height - y) * third) / 3), GLANCE)));

export type Share = { index: number; of: number };

/** Where so many pixels were cut for nothing, and hardly one with success, no more are. Nor after so many boxes that led nowhere. */
const VAIN = 48;
const SELDOM = 16;
const WASTED = 32_768;

/**
 * Settles block after block, each place once. Pixels that are open at first come last. One pixel can take long, so a null comes in
 * between for whoever wants to do something else.
 */
export function* picture(frame: Frame, machines: readonly Machine[], { index, of }: Share = { index: 0, of: 1 }): Generator<Block | null> {
  const { width, height } = frame;
  const settler = createSettler(machines[0]);
  let squares: [x: number, y: number][] = [];
  for (let y = 0; y < height; y += LARGEST) for (let x = 0; x < width; x += LARGEST) squares.push([x, y]);
  // Dealt out like cards, for squares side by side take equally long.
  const random = mulberry32(of);
  squares = squares.map((square) => ({ square, at: random() })).sort((a, b) => a.at - b.at).flatMap(({ square }, i) => (i % of === index ? [square] : []));
  const open: Block[] = [];
  const isDoubtful = machines.length === 1 && isLost(machines[0], frame);
  for (let size = LARGEST; size >= 1; size /= 2) {
    const cut: typeof squares = [];
    for (const [x, y] of squares) {
      if (x >= width || y >= height) continue;
      const block = size > 1 ? settler.whole(x, y, size) : settler.pixel(x, y, isDoubtful ? SAMPLE : GLANCE);
      if (block) {
        if (isUnsettled(block)) open.push(block);
        yield isUnsettled(block) ? null : block;
      } else if (isDoubtful && isBeyond(settler, frame, x, y, size)) yield { x, y, size, verdict: OPEN, evidence: { kind: 'open' } };
      else for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) cut.push([x + (i * size) / 2, y + (j * size) / 2]);
    }
    squares = cut;
  }
  // What rounding hides from one machine is seen by the next at a glance. Only then is it worth cutting further.
  const others = machines.slice(1).map((machine) => createSettler(machine));
  const rounds = [...others.map((by) => [by, GLANCE] as const), [settler, others.length ? QUICK : PATIENT] as const, ...others.map((by) => [by, PATIENT] as const)].map(([{ pixel }, budget]) => ({ pixel, budget, tried: 0, helped: 0 }));
  for (const first of open) {
    let block = first;
    for (const round of isDoubtful ? [] : rounds) {
      if (!isUnsettled(block)) break;
      if ((round.tried >= VAIN && round.helped * SELDOM < round.tried) || (round.tried - round.helped) * round.budget > WASTED) continue;
      const next = round.pixel(block.x, block.y, round.budget);
      round.tried += 1;
      if (block.verdict === OPEN ? next.verdict !== OPEN : !isUnsettled(next)) round.helped += 1;
      if (next.verdict !== OPEN) block = next;
      yield null;
    }
    yield block;
  }
}
