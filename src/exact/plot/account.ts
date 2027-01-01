/**
 * # The proof of one pixel
 *
 * Settles a single pixel once more with the slow machine and says how. The words carry the bounds that the proof stands on, rounded away
 * from what they are to show, so that nobody has to take a rounded number on trust. And the pixel itself becomes a window, in which the
 * same question is asked for thousands of smaller ones.
 */

import { ABOVE, AT, BELOW } from '../formula/parse.ts';
import { numberText } from '../formula/print.ts';
import { many } from '../../ground/plural.ts';
import { decimal, fraction, minus, over, superscript, ZERO, type Fraction } from '../numbers/fraction.ts';
import { wayAround } from './around.ts';
import { tensOf } from './axes.ts';
import { pointAt, widthOf } from './frames.ts';
import { NOWHERE, PARTS, type Frame } from './machine.ts';
import { machinesFor, picture } from './picture.ts';
import { ALL, always, createSettler, crossing, never, NOTHING, OPEN, pairIn, type Box, type Point } from './settle.ts';
import type { Question, Tape } from './tape.ts';
import { createWholes } from './wholes.ts';

/** Pixels on a side of the window that a pixel becomes. */
export const INSIDE = 64;
const SPARE = 160;
const BUDGET = 1365;
/** Digits behind the point that a reader may be shown. */
const LONGEST = 24;

export type Account = {
  x: number;
  y: number;
  verdict: number;
  /** Where the middle of the pixel lies, and how wide it is. */
  place: { x: string; y: string; width: string };
  answer: string;
  words: string;
  /** What was asked of each term that decides, and between which ends it lies. */
  bounds: { term: string; where: string; low: string; high: string }[];
  /** In parts of the pixel, from its upper left corner. */
  boxes: Box[];
  points: { at: Point; sign: '−' | '0' | '+' | '✓' }[];
  /** The small pixels inside. Null as long as they are still being asked for. */
  inside: Uint8Array | null;
};

export function roughly(value: Fraction): string {
  const tens = tensOf(value);
  if (tens >= -3 && tens < 6) return decimal(value, Math.max(0, 1 - tens));
  const shifted = tens < 0 ? fraction(value.over * 10n ** BigInt(-tens), value.under) : over(value, fraction(10n ** BigInt(tens)));
  const digits = decimal(shifted, 1);
  // Just below the next power, rounding leads up to it.
  return digits.startsWith('10') ? `1.0 × 10${superscript(tens + 1)}` : `${digits} × 10${superscript(tens)}`;
}

/** The terms on which it rests that a condition holds nowhere in a place, or everywhere. */
function decisive(question: Question, signs: readonly number[], holds: boolean): number[] {
  if (question.kind === 'term') return [question.of];
  const enough = question.kind === (holds ? 'or' : 'and');
  const clear = (part: Question) => (holds ? always(part, signs) : never(part, signs));
  return enough ? decisive(question.parts.find(clear)!, signs, holds) : [...new Set(question.parts.flatMap((part) => decisive(part, signs, holds)))];
}

/** Everything about one term that its signs in a place say. */
function meaning(name: string, signs: number, apart: Fraction | null): string {
  if (!(signs & (BELOW | AT | ABOVE))) return `${name} has no value`;
  const where = signs & NOWHERE ? ', where it has a value' : '';
  if (apart?.over === 0n) return `both sides are the same by the rules of algebra${where}`;
  if (apart) return `the left side is ${numberText(apart.over < 0n ? minus(ZERO, apart) : apart)} ${apart.over < 0n ? 'less' : 'more'} than the right one by the rules of algebra${where}`;
  const said: Record<number, string> = { [BELOW]: 'is below zero', [AT]: 'is zero', [ABOVE]: 'is above zero', [BELOW | AT]: 'is never above zero', [AT | ABOVE]: 'is never below zero', [BELOW | ABOVE]: 'is never zero', [BELOW | AT | ABOVE]: 'is a number like any other, and its square is never below zero' };
  return `${name} ${said[signs & (BELOW | AT | ABOVE)]}${where}`;
}

/** Comes to an end after many short steps, for the picture inside a pixel can take as long as a large one. */
export function* accountOf(tape: Tape, frame: Frame, x: number, y: number): Generator<Account | null, Account> {
  const said = verdictOn(tape, frame, x, y);
  yield said;
  const inner = { ...frame, power: frame.power - Math.log2(INSIDE), column: (frame.column + BigInt(x)) * BigInt(INSIDE), row: (frame.row - BigInt(y)) * BigInt(INSIDE), width: INSIDE, height: INSIDE };
  const inside = new Uint8Array(INSIDE * INSIDE).fill(OPEN);
  for (const block of picture(inner, machinesFor(tape, inner))) {
    yield null;
    if (!block) continue;
    for (let v = block.y; v < block.y + block.size; v++) inside.fill(block.verdict, v * INSIDE + block.x, v * INSIDE + block.x + block.size);
  }
  return { ...said, inside };
}

/** What is known of the pixel as a whole, and why. */
function verdictOn(tape: Tape, frame: Frame, x: number, y: number): Account {
  const machine = createWholes(tape, frame, SPARE);
  const { pixel, signsIn, signsAt } = createSettler(machine);
  const { verdict, evidence, perhapsAll } = pixel(x, y, BUDGET);
  const { question, names } = tape;
  const start: Point = [x * PARTS, y * PARTS];
  const here = ([left, top, right, bottom]: Box): Box => [left - start[0], top - start[1], right - start[0], bottom - start[1]];
  const at = ([u, v]: Point): Point => [u - start[0], v - start[1]];
  const width = widthOf(frame);
  const places = Math.max(0, 1 - tensOf(width));
  const [middleX, middleY] = pointAt(frame, x + 0.5, y + 0.5).map((value) => decimal(value, places));

  /** A length along one side as it is, or with as many digits as fit and a sign that there are more. */
  const exactly = (value: Fraction) => {
    const digits = value.under.toString(2).length - 1;
    return digits <= LONGEST ? decimal(value, digits) : `${decimal(value, Math.min(LONGEST, places + 4))}…`;
  };
  const told = (rest: Pick<Account, 'answer' | 'words'> & Partial<Account>): Account => ({ x, y, verdict, place: { x: middleX, y: middleY, width: roughly(width) }, bounds: [], boxes: [], points: [], inside: null, ...rest });
  const boundsOf = (term: number, where: string) => {
    const [low, high] = machine.spell(term);
    return { term: names[term], where, low, high };
  };

  switch (evidence.kind) {
    case 'open': return told({ answer: 'Not settled.', words: `After ${many(BUDGET, 'look')} it is still not known whether there is a point in this pixel. So it is marked as open, and not guessed.` });
    case 'between': {
      const { box, points } = evidence;
      const signs = points.map(signsAt);
      const term = crossing(question, signsIn(box), signs[0], signs[1]);
      const bounds = points.map((point, i) => {
        signsAt(point);
        return boundsOf(term, i ? 'at the other' : 'at one point');
      });
      return told({
        answer: 'The line passes here.',
        words: `At the two marked points ${names[term]} has different signs. Between them it has a value everywhere and never jumps, so on every way from one to the other it is zero somewhere.`,
        bounds,
        boxes: [here(box)],
        points: points.map((point, i) => ({ at: at(point), sign: signs[i][term] === BELOW ? '−' : '+' })),
      });
    }
    case 'around': {
      const { box } = evidence;
      const pair = pairIn(question, signsIn(box))!;
      const [one, other] = pair.map((term) => names[term]);
      return told({
        answer: 'They meet here.',
        words: `On the way round the marked square ${one} and ${other} are never zero together. Their signs change by turns, and after one round they have been through all four pairs. That is only so around a point where both are zero.`,
        bounds: pair.flatMap((term) => [BELOW, ABOVE].map((sign) => {
          wayAround(box).find((stretch) => signsIn(stretch)[term] === sign);
          return boundsOf(term, sign === BELOW ? 'on one stretch' : 'on another');
        })),
        boxes: [here(box)],
      });
    }
    case 'point': {
      const signs = signsAt(evidence.point);
      const isExact = signs.some((sign) => sign === AT);
      const [u, v] = pointAt(frame, evidence.point[0] / PARTS, evidence.point[1] / PARTS).map(exactly);
      return told({
        answer: isExact || perhapsAll ? 'There is a point.' : 'The edge passes here.',
        words: isExact ? `At the marked point, x = ${u} and y = ${v}, it holds exactly. Nothing had to be rounded there.` : perhapsAll ? 'It holds at the marked point. Whether it holds in all of the pixel could not be settled.' : 'It holds at the marked point. In another part of the pixel it does not, so the edge of what is true runs through it.',
        bounds: decisive(question, signs, true).map((term) => boundsOf(term, 'at the point')),
        points: [{ at: at(evidence.point), sign: isExact ? '0' : '✓' }],
      });
    }
    case 'boxes': {
      const { boxes } = evidence;
      const found = boxes.map((box) => {
        const signs = signsIn(box);
        return decisive(question, signs, verdict === ALL).map((term) => ({ term, signs: signs[term], bounds: boundsOf(term, boxes.length > 1 ? 'in one part' : 'in the pixel') }));
      });
      const said = [...new Set(found.flat().map(({ term, signs }) => meaning(names[term], signs, tape.apart[term])))];
      const place = boxes.length > 1 ? `In each of the ${boxes.length} parts` : 'Everywhere in this pixel';
      const why = said.length === 0 ? 'No power of a number above zero is ever zero.' : `${place} ${said.slice(0, 3).join(boxes.length > 1 ? ', or ' : ', and ')}${said.length > 3 ? ', and so on' : ''}.`;
      return told({
        answer: verdict === NOTHING ? 'There is nothing here.' : 'All of it is true.',
        words: `${why} ${verdict === NOTHING ? 'So no point of it belongs to the picture.' : 'So it holds at every point.'}`,
        bounds: found[0].map(({ bounds }) => bounds),
        boxes: boxes.map(here),
      });
    }
  }
}
