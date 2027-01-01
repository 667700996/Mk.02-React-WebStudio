/**
 * # A line worth a picture
 *
 * A picture can be asked what a line comes to, or how often it runs, before anyone has chosen a line. Then the page has to choose one, and
 * most lines would be a poor choice: the last one is only the colour once more, and a line that runs once everywhere makes an empty
 * rectangle. So a few dozen pixels, spread over the picture, are followed from beginning to end, and the line is taken on which they
 * differ.
 */

import { invocationFor, type Moment } from '../shader/fragment.ts';
import { interpret, type TraceNode } from '../shader/interpret.ts';
import type { Fragment } from '../shader/ir.ts';
import { typeOf } from './annotate.ts';
import { canOverhear } from './overhear.ts';

/** Pixels that are followed: no more than `MOST`, and no more than `LEAST` once they have taken so many values. */
const [MOST, LEAST, WORK] = [48, 12, 400_000];
/** Steps by which two places in a row are apart on a picture of 1 by 1: in this way they never fall into lines. */
const APART = [0.7548776662, 0.5698402911] as const;
/** What a line needs to come near and to tell apart, of all the pixels. */
const ENOUGH = 0.6;

/** What was seen of a line: at each pixel its last value, or null, and how often it ran. `outer`: it stands in main itself. */
type Seen = { node: TraceNode; outer: boolean; values: Array<readonly number[] | null>; times: number[] };
/** Follows pixels all over the picture. The lines come in the order in which they first ran. */
function follow(fragment: Fragment, moment: Moment) {
  const lines = new Map<TraceNode, Seen>();
  const colours: Array<readonly number[]> = [];
  for (let i = 0, work = 0; i < MOST && (i < LEAST || work < WORK); i++) {
    const [x, y] = APART.map((by, k) => Math.floor(((0.5 + i * by) % 1) * [moment.width, moment.height][k]));
    const { trace, outputs } = interpret(fragment, invocationFor(fragment, moment, x, y));
    work += trace.nodes.length;
    for (const step of trace.steps) {
      const node = trace.nodes[step];
      if (!lines.has(node)) lines.set(node, { node, outer: (trace.calls[trace.call[step]]?.parent ?? 0) < 0, values: [], times: [] });
      const seen = lines.get(node)!;
      [seen.values[i], seen.times[i]] = [trace.values[step], (seen.times[i] ?? 0) + 1];
    }
    colours.push(Object.values(outputs)[0]);
  }
  for (const seen of lines.values()) {
    seen.values = colours.map((_, i) => seen.values[i] ?? null);
    seen.times = colours.map((_, i) => seen.times[i] ?? 0);
  }
  return { colours, lines: [...lines.values()].filter(({ node }) => canOverhear(fragment, node)) };
}

const kinds = (list: readonly unknown[]) => new Set(list).size;
/** Why there is no such line: none runs more than once, or none is another at another pixel. */
export type Silence = 'once' | 'alike';

/**
 * The line whose picture tells most, or why none tells anything. For `times` it is one that runs more often at one pixel than at another,
 * in main if there is one that is nearly as good. For `value` it is a number that differs from pixel to pixel and is not the colour
 * again: the last one, for most is behind it.
 */
export function tellingLine(fragment: Fragment, moment: Moment, ask: 'value' | 'times'): TraceNode | Silence {
  const { colours, lines } = follow(fragment, moment);
  if (ask === 'times') {
    const most = (among: Seen[]) => among.reduce<Seen | null>((best, line) => (kinds(line.times) > (best ? kinds(best.times) : 1) ? line : best), null);
    const [best, outer] = [most(lines), most(lines.filter((line) => line.outer))];
    if (!best) return lines.some(({ times }) => Math.max(...times) > 1) ? 'alike' : 'once';
    return (outer && kinds(outer.times) * 2 >= kinds(best.times) ? outer : best).node;
  }
  const given = (value: readonly number[] | null, i: number) => value !== null && value.length > 1 && value.slice(0, 3).every((v, k) => Math.abs(v - colours[i][k]) < 1e-3);
  const telling = lines.filter(({ node, values }) =>
    (node.op === 'set' || node.op === 'return') && !(node.op === 'set' && node.variable.space === 'output')
    && kinds(values.map((value) => value && value.map((v) => v.toPrecision(3)).join())) >= ENOUGH * colours.length && !values.every((value, i) => value === null || given(value, i)));
  // A single number has a scale, which three numbers as red, green and blue do not have.
  return (telling.findLast(({ node }) => typeOf(node).size === 1) ?? telling.at(-1))?.node ?? 'alike';
}
