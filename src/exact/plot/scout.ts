/**
 * # A scout
 *
 * Where a line runs through a pixel hundreds of times, five points in a box rarely see it on both of its sides. And beside a pole it is
 * so steep that they never do. So somebody goes ahead who counts quickly and rounds as it comes, and tries many points. Nothing he says
 * is believed. He only names two points, and whether they prove anything is for the machine to find out.
 */

import { mulberry32 } from '../../lib/property.ts';
import { AT } from '../formula/parse.ts';
import { PARTS, type Frame } from './machine.ts';
import type { Box, Point } from './settle.ts';
import type { Question, Tape } from './tape.ts';
import { createSampler } from './usual.ts';

export type Pair = readonly [Point, Point];

const equations = (question: Question): number[] => (question.kind === 'term' ? (question.signs === AT ? [question.of] : []) : question.parts.flatMap(equations));
/** Steps on a line through a pixel, to begin with. */
const STEPS = 8;
/** Points that are tried for a pair, how many pairs, and how often each is halved. */
const GLANCES = 12;
const PAIRS = 3;
const HALVINGS = 8;
/** Steps towards a point where two equations hold, and how far apart the points lie that tell the slopes there. */
const STRIDES = 10;
const APART = PARTS / 64;

export function createScout(tape: Tape, { digits, power, column, row }: Frame) {
  /** What stands below a line, and is zero at a pole. It is looked at like the terms that are asked about. */
  const poles = tape.forks.flatMap(({ at }) => (tape.steps[at] === 'divide' ? [{ at: tape.b[at], alongX: -1, alongY: -1 }] : []));
  const sample = createSampler({ ...tape, asked: [...tape.asked, ...poles] });
  const step = digits * 2 ** power;
  const valuesAt = ([x, y]: Point) => sample((Number(column) + x / PARTS) * step, (Number(row) - y / PARTS) * step);
  const terms = equations(tape.question);

  /** The place on a line where a function comes to zero between two others, or closest to it if it does not change its sign. */
  function poleBetween(of: (at: number) => number, from: number, to: number): number {
    let [left, right] = [from, to];
    if (of(left) * of(right) < 0) {
      const isBelow = of(left) < 0;
      while (right - left > 1) {
        const middle = (left + right) >> 1;
        if (of(middle) < 0 === isBelow) left = middle;
        else right = middle;
      }
      return left;
    }
    for (; right - left > 2; ) {
      const third = Math.ceil((right - left) / 3);
      if (Math.abs(of(left + third)) < Math.abs(of(right - third))) right -= third;
      else left += third;
    }
    return (left + right) >> 1;
  }
  /** On either side of a pole, each time twice as far away, the first two points between which an equation may hold. */
  function* around(on: (at: number) => Point, pole: number, size: number): Generator<Pair> {
    for (const side of [-1, 1]) {
      let near = on(pole);
      let values = valuesAt(on(Math.max(0, Math.min(size, pole + side))));
      for (let by = 1; by < size; by *= 2) {
        const at = pole + side * by;
        if (at < 0 || at > size) break;
        const found = valuesAt(on(at));
        if (terms.some((term) => values[term] * found[term] < 0)) {
          yield [near, on(at)];
          break;
        }
        [near, values] = [on(at), found];
      }
    }
  }

  /** Two points halfway closer to each other, again and again, with a change of sign still between them. */
  function narrowed([one, other]: Pair): Pair {
    let [a, b] = [one, other];
    let values = valuesAt(a);
    const last = valuesAt(b);
    const term = terms.find((term) => values[term] * last[term] < 0)!;
    for (let i = 0; i < HALVINGS; i++) {
      const middle: Point = [(a[0] + b[0]) >> 1, (a[1] + b[1]) >> 1];
      const found = valuesAt(middle);
      if (found[term] * values[term] > 0) [a, values] = [middle, found];
      else b = middle;
    }
    return [a, b];
  }

  const scout = {
    /** For each equation two points in some boxes between which it may hold. The same boxes are always asked at the same points. */
    apart(boxes: readonly Box[], tries: number, again = 0): Pair[] {
      if (!terms.length) return [];
      const random = mulberry32(boxes[0][0] * 65_536 + boxes[0][1] + again);
      const below: (Point | undefined)[] = [];
      const above: (Point | undefined)[] = [];
      const isMissing = () => terms.some((term) => !below[term] || !above[term]);
      for (let i = 0; i < tries && isMissing(); i++) {
        const [left, top, right, bottom] = boxes[i % boxes.length];
        const point = [left + Math.floor(random() * (right - left + 1)), top + Math.floor(random() * (bottom - top + 1))] as const;
        const values = valuesAt(point);
        for (const term of terms) {
          if (values[term] < 0) below[term] ??= point;
          else if (values[term] > 0) above[term] ??= point;
        }
      }
      return terms.flatMap((term) => (below[term] && above[term] ? [[below[term], above[term]] as const] : []));
    },

    /** Where in a pixel two equations seem to hold at once, after Newton: along the slopes to where both would be zero. */
    meets([left, top, right, bottom]: Box, [one, other]: readonly [number, number]): Point | null {
      for (const [across, down] of [[2, 2], [1, 1], [3, 1], [1, 3], [3, 3]]) {
        let [x, y] = [left + ((right - left) * across) / 4, top + ((bottom - top) * down) / 4];
        for (let i = 0; i < STRIDES; i++) {
          const [here, east, south] = [valuesAt([x, y]), valuesAt([x + APART, y]), valuesAt([x, y + APART])];
          const [a, b, c, d] = [east[one] - here[one], south[one] - here[one], east[other] - here[other], south[other] - here[other]];
          const by = APART / (a * d - b * c);
          [x, y] = [x - (here[one] * d - here[other] * b) * by, y - (here[other] * a - here[one] * c) * by];
        }
        if (x >= left && x <= right && y >= top && y <= bottom) return [Math.round(x), Math.round(y)];
      }
      return null;
    },

    /**
     * Such points so close to each other that no pole or jump may lie between them. A line comes as near to a pole as one likes, so on
     * one line across the box and one down it the pole itself is looked for as well.
     */
    *close(box: Box): Generator<Pair> {
      if (!terms.length) return;
      for (let i = 1; i <= PAIRS; i++) for (const pair of scout.apart([box], GLANCES, i)) yield narrowed(pair);
      const [left, top, right, bottom] = box;
      const size = right - left;
      const lines = [(at: number): Point => [left + at, (top + bottom) >> 1], (at: number): Point => [(left + right) >> 1, top + at]];
      for (const on of lines) {
        for (let pole = tape.asked.length; pole < tape.asked.length + poles.length; pole++) {
          const under = (at: number) => valuesAt(on(at))[pole];
          const heights = Array.from({ length: STEPS + 1 }, (_, i) => under((i * size) / STEPS));
          for (let i = 0; i < STEPS; i++) {
            const [one, other] = [heights[i], heights[i + 1]];
            // It goes through zero here, or is lower at one end than anywhere beside it and may touch it.
            const isLow = Math.abs(one) <= Math.abs(other) ? !(Math.abs(heights[i - 1]) < Math.abs(one)) : !(Math.abs(heights[i + 2]) < Math.abs(other));
            if (one * other <= 0 || isLow) yield* around(on, poleBetween(under, (i * size) / STEPS, ((i + 1) * size) / STEPS), size);
          }
        }
      }
    },
  };
  return scout;
}
