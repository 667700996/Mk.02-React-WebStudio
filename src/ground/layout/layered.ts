/**
 * # Everything flows down
 *
 * The drawing of a circuit, of the control flow of a program, of a proof: nodes stand in rows, and arcs run from each row to a lower one.
 * It is made in the steps of Sugiyama. Arcs that close a cycle are turned around, ranks are chosen so that the arcs are short, long arcs
 * get a bend in every row they pass, the rows are put in an order with few crossings, and the columns are straightened. Arcs are given as
 * curves. They pass each row upright, in a gap that is kept free for them, and bend only between the rows. So no curve touches a node
 * other than its own two. To let the drawing flow to the right, exchange the two numbers of every size, and x and y in the result.
 */

import { columnsOf } from './align.ts';
import { arcsToTurn } from './cycles.ts';
import { componentsOf, graphOf } from './graph.ts';
import { rowsOf, sortLines, untangle, type Rows } from './order.ts';
import { ranksOf } from './simplex.ts';

export type Layered = {
  ranks: Int32Array;
  /** The middle of each node. The drawing begins at 0 on both axes and is `width` by `height` large. */
  x: Float32Array;
  y: Float32Array;
  width: number;
  height: number;
  /** Arc a is a chain of Bézier curves through the points start[a] to start[a + 1] - 1: one, then three for each curve. */
  routes: { start: Int32Array; points: Float32Array };
  /** The arcs that run upwards, because they close a cycle. */
  turned: Uint8Array;
};

type Options = {
  sizes: ArrayLike<number>;
  /** The free space between neighbours in a row, and between rows. */
  gap?: number;
  rowGap?: number;
  /** How much each arc wants to be short, or 1 for all. */
  weights?: ArrayLike<number>;
};

/** `arcs` holds two node numbers for every arc, from and to. */
export function layered(count: number, arcs: ArrayLike<number>, { sizes, gap = 24, rowGap = 40, weights }: Options): Layered {
  const total = arcs.length >> 1;
  const from = Int32Array.from({ length: total }, (_, arc) => arcs[arc * 2]);
  const to = Int32Array.from({ length: total }, (_, arc) => arcs[arc * 2 + 1]);
  const { of } = componentsOf(graphOf(count, arcs));
  const turned = arcsToTurn(count, from, to);
  const upper = from.map((node, arc) => (turned[arc] ? to[arc] : node));
  const lower = to.map((node, arc) => (turned[arc] ? from[arc] : node));
  // Arcs from a node to itself take no part until the end.
  const drawn = Int32Array.from(from.keys()).filter((arc) => from[arc] !== to[arc]);
  const wishes = Float64Array.from(drawn, (arc) => weights?.[arc] ?? 1);
  const ranks = ranksOf(count, drawn.map((arc) => upper[arc]), drawn.map((arc) => lower[arc]), wishes);
  /** The first line of each arc. Its other lines follow, and so do its bends. */
  const line = new Int32Array(total + 1);
  for (let arc = 0; arc < total; arc++) line[arc + 1] = line[arc] + ranks[lower[arc]] - ranks[upper[arc]];
  const nodes = count + line[total] - drawn.length;
  const rank = new Int32Array(nodes);
  const part = new Int32Array(nodes);
  rank.set(ranks);
  part.set(of);
  const tail = new Int32Array(line[total]);
  const head = new Int32Array(line[total]);
  let bend = count;
  for (const arc of drawn) {
    for (let k = line[arc]; k < line[arc + 1]; k++) {
      tail[k] = k === line[arc] ? upper[arc] : bend - 1;
      if (k + 1 === line[arc + 1]) head[k] = lower[arc];
      else {
        rank[bend] = rank[tail[k]] + 1;
        part[bend] = of[upper[arc]];
        head[k] = bend++;
      }
    }
  }
  const rows = rowsOf(rank, tail, head, part);
  untangle(rows, part);
  sortLines(rows);
  const widths = new Float64Array(nodes);
  for (let node = 0; node < count; node++) widths[node] = sizes[node * 2];
  const x = columnsOf(rows, widths, count, gap);
  let low = Infinity;
  let high = -Infinity;
  x.forEach((middle, node) => {
    low = Math.min(low, middle - widths[node] / 2);
    high = Math.max(high, middle + widths[node] / 2);
  });
  from.forEach((node, arc) => (high = node === to[arc] ? Math.max(high, x[node] + widths[node] / 2 + gap / 3) : high));
  for (let node = 0; node < nodes; node++) x[node] -= low;
  const heights = new Float64Array(rows.start.length - 1);
  for (let node = 0; node < count; node++) heights[ranks[node]] = Math.max(heights[ranks[node]], sizes[node * 2 + 1]);
  const tops = heights.slice();
  for (let r = 0, y = 0; r < tops.length; r++) {
    tops[r] = y;
    y += heights[r] + rowGap;
  }
  const middleOf = (node: number) => tops[ranks[node]] + heights[ranks[node]] / 2;
  const ports = portsOf(rows, count, widths, gap);
  const start = new Int32Array(total + 1);
  const points: number[] = [];
  for (let arc = 0; arc < total; arc++) {
    const [a, b] = [upper[arc], lower[arc]];
    const span: [number, number] = [middleOf(a) + sizes[a * 2 + 1] / 2, middleOf(b) - sizes[b * 2 + 1] / 2];
    const curve = a === b
      ? loop(x[a] + widths[a] / 2, middleOf(a), sizes[a * 2 + 1] / 4, gap / 3)
      : trace(rows, line[arc], line[arc + 1], x, ports, tops, heights, span, rank);
    if (turned[arc]) for (let k = curve.length - 2; k >= 0; k -= 2) points.push(curve[k], curve[k + 1]);
    else points.push(...curve);
    start[arc + 1] = points.length >> 1;
  }
  return {
    ranks,
    x: Float32Array.from(x.subarray(0, count)),
    y: Float32Array.from(ranks, (_, node) => middleOf(node)),
    width: count > 0 ? high - low : 0,
    height: count > 0 ? tops[tops.length - 1] + heights[heights.length - 1] : 0,
    routes: { start, points: Float32Array.from(points) },
    turned,
  };
}
/** Where each line leaves its upper node and enters its lower one, from the middle: side by side in the order of the other ends. */
function portsOf({ tail, above, below }: Rows, bends: number, widths: Float64Array, gap: number) {
  const ports = { out: new Float64Array(tail.length), into: new Float64Array(tail.length) };
  for (const [lists, port] of [[below, ports.out], [above, ports.into]] as const) {
    for (let node = 0; node < bends; node++) {
      const lines = lists.start[node + 1] - lists.start[node];
      const space = Math.min(gap, widths[node] / lines);
      for (let k = 0; k < lines; k++) port[lists.items[lists.start[node] + k]] = (k - (lines - 1) / 2) * space;
    }
  }
  return ports;
}

/** The curve along the lines of one arc, from the lower edge of its upper node to the upper edge of the other. */
function trace(
  { tail, head }: Rows, first: number, end: number, x: Float64Array, ports: { out: Float64Array; into: Float64Array },
  tops: Float64Array, heights: Float64Array, [begin, stop]: [number, number], rank: Int32Array,
): number[] {
  const curve = [x[tail[first]] + ports.out[first], begin];
  const upright = (y: number) => {
    const [from, at] = [curve[curve.length - 1], curve[curve.length - 2]];
    if (y > from) curve.push(at, from + (y - from) / 3, at, y - (y - from) / 3, at, y);
  };
  for (let k = first; k < end; k++) {
    const above = rank[tail[k]];
    const bottom = tops[above] + heights[above];
    upright(bottom);
    const at = x[tail[k]] + ports.out[k];
    const next = x[head[k]] + ports.into[k];
    const half = (bottom + tops[above + 1]) / 2;
    curve.push(at, half, next, half, next, tops[above + 1]);
  }
  upright(stop);
  return curve;
}

/** A small ear at the right side of a node. */
function loop(side: number, middle: number, half: number, reach: number): number[] {
  return [side, middle - half, side + reach, middle - half * 2, side + reach, middle + half * 2, side, middle + half];
}