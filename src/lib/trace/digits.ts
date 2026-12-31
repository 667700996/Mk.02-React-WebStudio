/**
 * # Where the digits go
 *
 * A float has about seven digits. One run of a pixel in 32 bits and one in 64, laid side by side,
 * show how many of them are right in every number on the way. From the colour the way leads back:
 * from each number to the least exact of those it was made of, until there is nothing before it.
 * A digit counts as lost where it was last there. So the losses add up to all that is missing.
 */

import type { Trace as Run } from '../shader/interpret.ts';
import type { Fragment } from '../shader/ir.ts';

type Trace = Run<Fragment>;

/** As many digits as a float can have right. */
export const MOST = 24 * Math.log10(2);

/** Digits of a number that are right, or of the least exact of several. */
export function digitsOf(near: readonly number[], exact: readonly number[]): number {
  return near.reduce((least, v, i) => {
    if (Object.is(v, exact[i]) || v === exact[i]) return least;
    const share = Math.abs(v - exact[i]) / Math.abs(exact[i]);
    return Math.min(least, Number.isFinite(share) ? Math.max(0, -Math.log10(share)) : 0);
  }, MOST);
}

/** A line of the text, and the digits that are lost on it. */
export type Loss = { /** Where in the text most of them are lost. */ start: number; lost: number };
export type Losses = {
  /** The greatest loss first. */
  losses: Loss[];
  /** Digits that are right in the end. */
  left: number;
  /** Where the two runs went different ways, if they did. Then this is the end: after it they cannot be compared. */
  parted: number | null;
};

/** Fewer digits than this are not worth a word. */
const FEW = 0.3;

/** Which numbers of an input went into number `k` of an event. */
function partsOf(run: Trace, event: number, k: number, input: number): number[] {
  const node = run.nodes[event];
  const given = run.inputs[event];
  const length = run.values[given[input]].length;
  const all = Array.from({ length }, (_, i) => i);
  if (node.op === 'swizzle') return [node.indices[k]];
  if (node.op === 'set' && node.indices) {
    const at = node.indices.indexOf(k);
    return at < 0 ? (input ? [k] : []) : input ? [] : [at];
  }
  if (node.op === 'construct') {
    const at = k - given.slice(0, input).reduce((sum, each) => sum + run.values[each].length, 0);
    return at >= 0 && at < length ? [at] : [];
  }
  if ((node.op === 'library' && !node.each) || run.values[event].length === 1) return all;
  return length === run.values[event].length ? [k] : all;
}

/** Lays two runs of one pixel side by side, and follows the event `last` back to where its digits went. */
export function lossesOf(near: Trace, exact: Trace, last: number, lineOf: (offset: number) => number): Losses {
  const other = near.nodes.findIndex((node, event) => {
    const twin = exact.nodes[event];
    return node.op !== twin?.op || node.start !== twin.start || node.end !== twin.end;
  });
  const decides = (event: number) => {
    const node = near.nodes[event];
    return (node.op === 'if' || ('type' in node && node.type.scalar === 'bool')) && near.values[event][0] !== exact.values[event][0];
  };
  let end = last;
  if (other >= 0) for (end = other - 1; end > 0 && !decides(end); end--);
  const right = (event: number, k: number) => digitsOf([near.values[event][k]], [exact.values[event][k]]);
  /** The least exact number among some of an event. */
  const least = (event: number, parts: number[]) => parts.reduce((found, k) => (right(event, k) < right(event, found) ? k : found), parts[0]);

  const lines = new Map<number, Loss & { /** At once. */ worst: number }>();
  let [event, k] = [end, least(end, near.values[end].map((_, i) => i))];
  const left = right(event, k);
  /** The most digits that were right from here on. */
  let most = left;
  for (;;) {
    const from = near.inputs[event].flatMap((input, i) => {
      const parts = partsOf(near, event, k, i);
      return parts.length ? [[input, least(input, parts)] as const] : [];
    });
    const next = from.length ? from.reduce((found, each) => (right(...each) < right(...found) ? each : found)) : null;
    const lost = (next ? right(...next) : MOST) - most;
    if (lost > 0) {
      most += lost;
      const { start } = near.nodes[event];
      const line = lines.get(lineOf(start)) ?? { start, lost: 0, worst: 0 };
      lines.set(lineOf(start), { start: lost > line.worst ? start : line.start, lost: line.lost + lost, worst: Math.max(line.worst, lost) });
    }
    if (!next) break;
    [event, k] = next;
  }
  const losses = [...lines.values()].filter(({ lost }) => lost >= FEW).sort((a, b) => b.lost - a.lost).map(({ start, lost }) => ({ start, lost }));
  return { losses, left, parted: other >= 0 ? near.nodes[end].start : null };
}
