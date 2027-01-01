/**
 * # Untangling rows
 *
 * With the nodes in rows and every line running from one row to the next, only the order within the rows decides how often lines cross.
 * The best order is out of reach, so two simple ideas take turns, as in the method of Sugiyama and its later refinements. Each node moves
 * to the average place of its neighbours in the row before, sweeping down and up. Then neighbours in a row change places as long as that
 * removes a crossing. The crossings are counted exactly. Read from left to right by their upper ends, the lines cross where their lower
 * ends are out of order, and a tree of running sums counts those pairs in the time of a sort.
 */

import { mulberry32 } from '../../lib/property.ts';
import { listsBy } from './graph.ts';
type Lists = ReturnType<typeof listsBy>;
export type Rows = {
  /** The nodes of all rows from left to right. Row r runs from start[r] up to start[r + 1]. */
  order: Int32Array;
  start: Int32Array;
  place: Int32Array;
  /** The lines, each from a row to the next one, and those above and below each node. */
  tail: Int32Array;
  head: Int32Array;
  above: Lists;
  below: Lists;
};

/** Rounds of sweeping, and rounds without a better order after which to stop. */
const ROUNDS = 24;
const PATIENCE = 5;
/** Small drawings begin again from other orders, as long as the lines of all starts together stay below a limit. */
const STARTS = 12;
const LINES = 6000;

/** Puts the nodes into rows in the order in which a walk along the lines meets them, which already draws a tree without crossings. */
export function rowsOf(rank: Int32Array, tail: Int32Array, head: Int32Array, part: Int32Array): Rows {
  const count = rank.length;
  const { start } = listsBy(rank.reduce((most, one) => Math.max(most, one + 1), 0), rank);
  const rows: Rows = {
    order: new Int32Array(count), start, place: new Int32Array(count).fill(-1),
    tail, head, above: listsBy(count, head), below: listsBy(count, tail),
  };
  const filled = new Int32Array(start.length);
  const waiting: number[] = [];
  const starts = Int32Array.from(rank.keys()).sort((a, b) => part[a] - part[b] || rank[a] - rank[b] || a - b);
  for (const first of starts) {
    waiting.push(first);
    while (waiting.length > 0) {
      const node = waiting.pop()!;
      if (rows.place[node] >= 0) continue;
      rows.place[node] = filled[rank[node]]++;
      rows.order[start[rank[node]] + rows.place[node]] = node;
      for (let k = rows.below.start[node + 1] - 1; k >= rows.below.start[node]; k--) waiting.push(head[rows.below.items[k]]);
    }
  }
  return rows;
}

/** Sorts the lines below each node of row `r` by the places of their lower ends, by dealing them out from there. */
function sortBelow({ order, start, tail, above, below }: Rows, r: number, next: Int32Array) {
  for (let k = start[r]; k < start[r + 1]; k++) next[order[k]] = below.start[order[k]];
  for (let k = start[r + 1]; k < start[r + 2]; k++) {
    for (let at = above.start[order[k]]; at < above.start[order[k] + 1]; at++) below.items[next[tail[above.items[at]]]++] = above.items[at];
  }
}

function sortAbove({ order, start, head, above, below }: Rows, r: number, next: Int32Array) {
  for (let k = start[r]; k < start[r + 1]; k++) next[order[k]] = above.start[order[k]];
  for (let k = start[r - 1]; k < start[r]; k++) {
    for (let at = below.start[order[k]]; at < below.start[order[k] + 1]; at++) above.items[next[head[below.items[at]]]++] = below.items[at];
  }
}

export function sortLines(rows: Rows) {
  const next = new Int32Array(rows.place.length);
  for (let r = 0; r + 2 < rows.start.length; r++) sortBelow(rows, r, next);
  for (let r = 1; r + 1 < rows.start.length; r++) sortAbove(rows, r, next);
}

/** How many pairs of lines cross in the whole drawing. */
export function crossingsOf(rows: Rows): number {
  const { order, start, place, head, below } = rows;
  const next = new Int32Array(place.length);
  let crossings = 0;
  for (let r = 0; r + 2 < start.length; r++) {
    sortBelow(rows, r, next);
    let leaves = 1;
    while (leaves < start[r + 2] - start[r + 1]) leaves *= 2;
    // The sums over halves, quarters and so on of the lower row: node i has the children 2i and 2i + 1.
    const sums = new Int32Array(leaves * 2);
    for (let k = start[r]; k < start[r + 1]; k++) {
      for (let at = below.start[order[k]]; at < below.start[order[k] + 1]; at++) {
        for (let i = leaves + place[head[below.items[at]]]; i > 0; i >>= 1) {
          sums[i]++;
          if (i > 1 && !(i & 1)) crossings += sums[i + 1];
        }
      }
    }
  }
  return crossings;
}

/** Looks for an order with few crossings. The nodes of a part stay together, parts from left to right. */
export function untangle(rows: Rows, part: Int32Array) {
  let least = crossingsOf(rows);
  const order = rows.order.slice();
  const next = new Int32Array(rows.place.length);
  const wanted = new Float64Array(rows.place.length);
  const last = rows.start.length - 2;
  const starts = Math.max(1, Math.min(STARTS, Math.floor(LINES / rows.tail.length)));
  for (let begin = 0; begin < starts && least > 0; begin++) {
    if (begin > 0) {
      const random = mulberry32(begin);
      for (let node = 0; node < wanted.length; node++) wanted[node] = random();
      for (let r = 0; r <= last; r++) sortRow(rows, r, wanted, false, part);
    }
    let best = Infinity;
    for (let round = 0, idle = 0; round < ROUNDS && idle < PATIENCE && best > 0; round++) {
      const down = round % 2 === 0;
      // Equal averages change sides every other round, or the search would come back to where it was.
      const flip = round % 4 > 1;
      for (let k = 1; k <= last; k++) average(rows, down ? k : last - k, down, flip, part, wanted);
      for (let r = 0; r <= last; r++) swapNeighbours(rows, r, part, next);
      const crossings = crossingsOf(rows);
      idle = crossings < best ? 0 : idle + 1;
      best = Math.min(best, crossings);
      if (crossings >= least) continue;
      least = crossings;
      order.set(rows.order);
    }
  }
  rows.order.set(order);
  for (let r = 0; r <= last; r++) number(rows, r);
  // In the end no exchange of two neighbours is left that would help.
  for (let before = Infinity; least < before;) {
    before = least;
    for (let r = 0; r <= last; r++) swapNeighbours(rows, r, part, next);
    least = crossingsOf(rows);
  }
}

/** Sorts a row by what its nodes want. Those that want the same keep their order, or change it if `flip` is set. */
function sortRow(rows: Rows, r: number, wanted: Float64Array, flip: boolean, part: Int32Array) {
  const { order, start, place } = rows;
  order.subarray(start[r], start[r + 1])
    .sort((a, b) => part[a] - part[b] || wanted[a] - wanted[b] || (flip ? place[b] - place[a] : place[a] - place[b]));
  number(rows, r);
}

function number({ order, start, place }: Rows, r: number) {
  for (let k = start[r]; k < start[r + 1]; k++) place[order[k]] = k - start[r];
}

function average(rows: Rows, r: number, down: boolean, flip: boolean, part: Int32Array, wanted: Float64Array) {
  const { order, start, place, tail, head } = rows;
  const lists = down ? rows.above : rows.below;
  const ends = down ? tail : head;
  for (const node of order.subarray(start[r], start[r + 1])) {
    let sum = 0;
    for (let k = lists.start[node]; k < lists.start[node + 1]; k++) sum += place[ends[lists.items[k]]];
    const lines = lists.start[node + 1] - lists.start[node];
    wanted[node] = lines > 0 ? sum / lines : place[node];
  }
  sortRow(rows, r, wanted, flip, part);
}

/** Lets neighbours change places while that removes crossings, with both rows next to theirs held still. */
function swapNeighbours(rows: Rows, r: number, part: Int32Array, next: Int32Array) {
  const { order, start, tail, head, above, below, place } = rows;
  if (r > 0) sortAbove(rows, r, next);
  if (r + 2 < start.length) sortBelow(rows, r, next);
  for (let better = true; better;) {
    better = false;
    for (let k = start[r] + 1; k < start[r + 1]; k++) {
      const [left, right] = [order[k - 1], order[k]];
      if (part[left] !== part[right] || gain(above, tail, place, left, right) + gain(below, head, place, left, right) <= 0) continue;
      order[k - 1] = right;
      order[k] = left;
      better = true;
    }
  }
  number(rows, r);
}

/** How many crossings between the lines of two neighbours on one side would go if they changed places. */
function gain({ start, items }: Lists, ends: Int32Array, place: Int32Array, left: number, right: number): number {
  let balance = 0;
  let smaller = start[right];
  let equal = start[right];
  const end = start[right + 1];
  for (let k = start[left]; k < start[left + 1]; k++) {
    const at = place[ends[items[k]]];
    while (smaller < end && place[ends[items[smaller]]] < at) smaller++;
    while (equal < end && place[ends[items[equal]]] <= at) equal++;
    balance += smaller - start[right] - (end - equal);
  }
  return balance;
}