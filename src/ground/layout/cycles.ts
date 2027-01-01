/**
 * # Against the current
 *
 * A drawing in ranks needs arcs that all point one way, so a graph with cycles has to have some of its arcs turned around first. The
 * fewest possible are hard to find. The method of Eades, Lin and Smyth comes close in linear time. It sets the nodes in a row: whatever
 * has no way out goes to the end, whatever has no way in to the front, and when neither is left, the node with the largest surplus of
 * ways out goes to the front. The arcs that then point backwards are the ones to turn. Of m arcs between n nodes, of which no two are
 * opposite, never more than m/2 - n/6 are turned.
 */

import { listsBy } from './graph.ts';

/** Marks the arcs to turn around so that no cycle remains. Arcs from a node to itself are left alone. */
export function arcsToTurn(count: number, tail: Int32Array, head: Int32Array): Uint8Array {
  const out = listsBy(count, tail);
  const into = listsBy(count, head);
  const ways = new Int32Array(count * 2);
  for (let arc = 0; arc < tail.length; arc++) {
    if (tail[arc] === head[arc]) continue;
    ways[tail[arc] * 2]++;
    ways[head[arc] * 2 + 1]++;
  }
  // The free nodes in linked lists: without a way out, then by their surplus, then without a way in.
  const most = ways.reduce((far, one) => Math.max(far, one), 0);
  const source = most * 2 + 2;
  const first = new Int32Array(source + 1).fill(-1);
  const next = new Int32Array(count);
  const previous = new Int32Array(count);
  const list = new Int32Array(count);
  let highest = 0;
  const enter = (node: number) => {
    const [out, into] = [ways[node * 2], ways[node * 2 + 1]];
    const at = out === 0 ? 0 : into === 0 ? source : out - into + most + 1;
    list[node] = at;
    previous[node] = -1;
    next[node] = first[at];
    if (first[at] >= 0) previous[first[at]] = node;
    first[at] = node;
    if (at < source) highest = Math.max(highest, at);
  };
  const leave = (node: number) => {
    if (previous[node] >= 0) next[previous[node]] = next[node];
    else first[list[node]] = next[node];
    if (next[node] >= 0) previous[next[node]] = previous[node];
  };
  // From the last to the first, so that of equal nodes the first in the numbering goes to the front.
  for (let node = count - 1; node >= 0; node--) enter(node);
  const place = new Int32Array(count).fill(-1);
  let front = 0;
  let back = count - 1;
  while (front <= back) {
    while (highest > 0 && first[highest] < 0) highest--;
    const from = first[0] >= 0 ? 0 : first[source] >= 0 ? source : highest;
    const node = first[from];
    leave(node);
    place[node] = from === 0 ? back-- : front++;
    for (const [lists, ends, side] of [[out, head, 1], [into, tail, 0]] as const) {
      for (let k = lists.start[node]; k < lists.start[node + 1]; k++) {
        const end = ends[lists.items[k]];
        if (place[end] >= 0) continue;
        leave(end);
        ways[end * 2 + side]--;
        enter(end);
      }
    }
  }
  return Uint8Array.from(tail, (from, arc) => (place[from] > place[head[arc]] ? 1 : 0));
}