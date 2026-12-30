/**
 * # Drawing a graph
 *
 * Places a few thousand nodes so that the shape of a computation shows. Across: how many operations
 * lie between a node and the inputs, so work runs from left to right. Down: each node near those it
 * is computed from and those that use it, found by letting every column settle against its
 * neighbours, forth and back, a few times over.
 */

import type { GraphNode } from '../shader/graph.ts';

export type Place = { x: number; y: number };

const SWEEPS = 24;

/** A place from 0 to 1, both ways, for each of `shown`; null for the other nodes. */
export function layOut(nodes: readonly GraphNode[], shown: ReadonlySet<number>): (Place | null)[] {
  const used = nodes.map((): number[] => []);
  const column: number[] = [];
  const columns: number[][] = [];
  for (const id of [...shown].sort((a, b) => a - b)) {
    const { args } = nodes[id];
    column[id] = args.length ? 1 + Math.max(...args.map((arg) => column[arg])) : 0;
    args.forEach((arg) => used[arg].push(id));
  }
  // A constant or an input stands just before its first use, not all the way back.
  for (const id of shown) if (!nodes[id].args.length && used[id].length) column[id] = Math.min(...used[id].map((user) => column[user])) - 1;
  for (const id of shown) (columns[column[id]] ??= []).push(id);

  const at = Array<number>(nodes.length).fill(0);
  const spread = (ids: number[]) => ids.forEach((id, i) => (at[id] = (i + 0.5) / ids.length));
  columns.forEach(spread);
  const middle = (ids: readonly number[], own: number) => (ids.length ? ids.reduce((sum, id) => sum + at[id], 0) / ids.length : own);
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    const order = sweep % 2 ? [...columns].reverse() : columns;
    for (const ids of order) {
      const wish = new Map(ids.map((id) => [id, sweep % 2 ? middle(used[id], at[id]) : middle(nodes[id].args, at[id])]));
      ids.sort((a, b) => wish.get(a)! - wish.get(b)! || a - b);
      spread(ids);
    }
  }
  const last = columns.length - 1;
  return nodes.map((_, id) => (shown.has(id) ? { x: column[id] / last, y: at[id] } : null));
}
