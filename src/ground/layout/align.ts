/**
 * # Long lines run straight
 *
 * The order in the rows is settled, and now each node needs a coordinate. The method of Brandes and Köpf hangs every node under the
 * middle one of its neighbours, so that whole chains stand in one column, and then pushes the columns together as far as the nodes in
 * them allow. This is done four times, from above and from below and from the left and from the right, and each node ends up in the
 * middle of its four places. What is symmetrical comes out symmetrical. The columns are pushed together as a graph without cycles, along
 * its longest paths, and not by the classes of the original paper. Those go wrong in rare cases, as its authors have shown, and know
 * nothing of widths.
 */

import type { Rows } from './order.ts';

/** The middle of each node. Nodes from `bends` on are bends of long lines and need only half the gap. */
export function columnsOf(rows: Rows, widths: Float64Array, bends: number, gap: number): Float64Array {
  const crossed = crossedLines(rows, bends);
  const apart = (a: number, b: number) => (widths[a] + widths[b]) / 2 + (a < bends && b < bends ? gap : gap / 2);
  const layouts = [[true, 1], [true, -1], [false, 1], [false, -1]].map(([down, way]) => {
    const { root, below } = hang(rows, crossed, down as boolean, way as 1 | -1);
    return { way, at: pushTogether(rows, root, below, apart, way as 1 | -1) };
  });
  const edges = layouts.map(({ at }) => {
    let low = Infinity;
    let high = -Infinity;
    at.forEach((x, node) => {
      low = Math.min(low, x - widths[node] / 2);
      high = Math.max(high, x + widths[node] / 2);
    });
    return { low, high };
  });
  const narrow = edges.reduce((best, one) => (one.high - one.low < best.high - best.low ? one : best));
  const shifts = layouts.map(({ way }, k) => (way === 1 ? narrow.low - edges[k].low : narrow.high - edges[k].high));
  return widths.map((_, node) => {
    const four = layouts.map(({ at }, k) => at[node] + shifts[k]).sort((a, b) => a - b);
    return (four[1] + four[2]) / 2;
  });
}

/** Marks the lines that cross the middle of a long line, which has the right of way. */
function crossedLines({ order, start, place, tail, above }: Rows, bends: number): Uint8Array {
  const crossed = new Uint8Array(tail.length);
  for (let r = 1; r + 1 < start.length; r++) {
    let from = 0;
    let waiting = start[r];
    for (let k = start[r]; k < start[r + 1]; k++) {
      const node = order[k];
      const upper = node >= bends ? tail[above.items[above.start[node]]] : -1;
      const long = upper >= bends;
      if (!long && k + 1 < start[r + 1]) continue;
      const to = long ? place[upper] : Infinity;
      for (; waiting <= k; waiting++) {
        const other = order[waiting];
        for (let at = above.start[other]; at < above.start[other + 1]; at++) {
          const end = tail[above.items[at]];
          if ((place[end] < from || place[end] > to) && (other < bends || end < bends)) crossed[above.items[at]] = 1;
        }
      }
      from = to;
    }
  }
  return crossed;
}

/** Hangs the nodes under each other: the first node of each column, and the next one, which after the last is the first again. */
function hang({ order, start, place, tail, head, above, below: beneath }: Rows, crossed: Uint8Array, down: boolean, way: 1 | -1) {
  const root = Int32Array.from(place.keys());
  const below = root.slice();
  const lists = down ? above : beneath;
  const ends = down ? tail : head;
  const last = start.length - 2;
  for (let r = 1; r <= last; r++) {
    const row = down ? r : last - r;
    let free = -Infinity;
    for (let k = way === 1 ? start[row] : start[row + 1] - 1; k >= start[row] && k < start[row + 1]; k += way) {
      const node = order[k];
      const lines = lists.start[node + 1] - lists.start[node];
      if (lines === 0) continue;
      const middles = [(lines - 1) >> 1, lines >> 1];
      for (const middle of way === 1 ? middles : middles.reverse()) {
        const line = lists.items[lists.start[node] + middle];
        const end = ends[line];
        if (below[node] !== node || crossed[line] || place[end] * way <= free) continue;
        below[end] = node;
        root[node] = root[end];
        below[node] = root[node];
        free = place[end] * way;
      }
    }
  }
  return { root, below };
}

type Apart = (a: number, b: number) => number;

function pushTogether({ order, start, place }: Rows, root: Int32Array, below: Int32Array, apart: Apart, way: 1 | -1) {
  const at = new Float64Array(root.length);
  /** The next node in the row, in the direction of the push. */
  const beside = new Int32Array(root.length).fill(-1);
  const waiting = new Int32Array(root.length);
  for (let r = 0; r + 1 < start.length; r++) {
    for (let k = start[r]; k < start[r + 1]; k++) {
      const next = place[order[k]] + way;
      if (next < 0 || next >= start[r + 1] - start[r]) continue;
      beside[order[k]] = order[start[r] + next];
      waiting[root[beside[order[k]]]]++;
    }
  }
  const ready = [...root.keys()].filter((node) => root[node] === node && waiting[node] === 0);
  const eachBeside = (column: number, visit: (other: number, distance: number) => void) => {
    let node = column;
    do {
      if (beside[node] >= 0) visit(root[beside[node]], apart(node, beside[node]));
      node = below[node];
    } while (node !== column);
  };
  for (const column of ready) {
    eachBeside(column, (other, distance) => {
      at[other] = Math.max(at[other], at[column] + distance);
      if (--waiting[other] === 0) ready.push(other);
    });
  }
  // Back again, each column moves up to its neighbours. Otherwise it would stay where nothing holds it.
  for (const column of ready.reverse()) {
    let room = Infinity;
    eachBeside(column, (other, distance) => (room = Math.min(room, at[other] - distance)));
    if (room < Infinity) at[column] = Math.max(at[column], room);
  }
  return at.map((_, node) => at[root[node]] * way);
}