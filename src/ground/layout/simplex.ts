/**
 * # Every node on its rank
 *
 * An arc points down, by at least one rank, and long arcs clutter a drawing. So the ranks are the solution of a linear program: the sum
 * of all arc lengths, each times its weight, has to be as small as it can be. The network simplex method of Gansner, Koutsofios, North
 * and Vo solves it exactly, and in whole numbers. It walks from one spanning tree of tight arcs to the next. Cutting a tree arc leaves
 * two halves, and the weights that cross between them tell whether pulling the halves apart would shorten the sum. For this the weights
 * that leave each subtree, less those that enter it, are kept. An exchange of two arcs changes them along two paths only. When no cut
 * promises anything, the ranks are optimal.
 */

import { componentsOf, graphOf, listsBy } from './graph.ts';

/** After so many exchanges per node that moved nothing, the rule of Bland decides. It cannot go in circles. */
const PATIENCE = 2;
/** Cuts to compare before one is made. */
const CANDIDATES = 30;

/** Ranks for a graph without cycles, from 0 in each connected part, with the least weighted length of all arcs. */
export function ranksOf(count: number, tail: Int32Array, head: Int32Array, weight: ArrayLike<number>): Int32Array {
  // A root above everything holds the parts together. Its arcs weigh nothing and cannot change the optimum.
  const entered = new Uint8Array(count);
  for (const node of head) entered[node] = 1;
  const sources = Int32Array.from(entered.keys()).filter((node) => !entered[node]);
  const tails = Int32Array.from([...tail, ...sources.map(() => count)]);
  const heads = Int32Array.from([...head, ...sources]);
  const weights = Float64Array.from(tails, (_, arc) => (arc < tail.length ? weight[arc] : 0));
  const ranks = solve(count + 1, tails, heads, weights).subarray(0, count);
  const pairs = new Int32Array(tail.length * 2);
  for (let arc = 0; arc < tail.length; arc++) pairs.set([tail[arc], head[arc]], arc * 2);
  const { parts, of } = componentsOf(graphOf(count, pairs));
  const top = new Int32Array(parts).fill(2 ** 30);
  ranks.forEach((rank, node) => (top[of[node]] = Math.min(top[of[node]], rank)));
  return ranks.map((rank, node) => rank - top[of[node]]);
}

function solve(count: number, tail: Int32Array, head: Int32Array, weight: Float64Array): Int32Array {
  const out = listsBy(count, tail);
  const into = listsBy(count, head);
  const ranks = longestPaths(count, head, out, into);
  const up = growTree(count, tail, head, ranks);
  const inTree = new Uint8Array(tail.length);
  for (const arc of up) if (arc >= 0) inTree[arc] = 1;
  const root = count - 1;
  const slackOf = (arc: number) => ranks[head[arc]] - ranks[tail[arc]] - 1;
  const above = (node: number) => tail[up[node]] + head[up[node]] - node;
  /** The nodes of the subtree gathered last, each after the one above it, and for every node when it was gathered. */
  const subtree = new Int32Array(count);
  const seen = new Int32Array(count);
  let turn = 0;
  function gather(top: number): number {
    seen[top] = ++turn;
    subtree[0] = top;
    let size = 1;
    for (let next = 0; next < size; next++) {
      const node = subtree[next];
      for (let k = out.start[node]; k < out.start[node + 1]; k++) {
        const arc = out.items[k];
        if (!inTree[arc] || arc === up[node]) continue;
        seen[head[arc]] = turn;
        subtree[size++] = head[arc];
      }
      for (let k = into.start[node]; k < into.start[node + 1]; k++) {
        const arc = into.items[k];
        if (!inTree[arc] || arc === up[node]) continue;
        seen[tail[arc]] = turn;
        subtree[size++] = tail[arc];
      }
    }
    return size;
  }

  /** For each subtree, the weights of the arcs that leave it less those that enter it. */
  const surplus = new Float64Array(count);
  for (let arc = 0; arc < tail.length; arc++) {
    surplus[tail[arc]] += weight[arc];
    surplus[head[arc]] -= weight[arc];
  }
  for (let k = gather(root) - 1; k > 0; k--) surplus[above(subtree[k])] += surplus[subtree[k]];

  /** The arc with the least slack that joins the subtree to the rest the other way than the arc above it does. */
  function arcToEnter(top: number, size: number): number {
    const leaves = tail[up[top]] === top;
    const lists = leaves ? into : out;
    const ends = leaves ? tail : head;
    let best = -1;
    let least = Infinity;
    for (let k = 0; k < size; k++) {
      const node = subtree[k];
      for (let at = lists.start[node]; at < lists.start[node + 1]; at++) {
        const arc = lists.items[at];
        if (seen[ends[arc]] === turn) continue;
        const slack = slackOf(arc);
        if (slack > least || (slack === least && arc > best)) continue;
        best = arc;
        least = slack;
      }
    }
    return best;
  }

  /** Cuts the tree above `top` where that shortens the sum, and joins it again. Says how far the subtree moved. */
  function exchange(top: number): number {
    const size = gather(top);
    const entering = arcToEnter(top, size);
    const leaving = up[top];
    const slack = slackOf(entering);
    const way = tail[leaving] === top ? -slack : slack;
    if (slack > 0) for (let k = 0; k < size; k++) ranks[subtree[k]] += way;
    const within = seen[tail[entering]] === turn ? tail[entering] : head[entering];
    const moved = surplus[top];
    for (let node = tail[entering] + head[entering] - within; node !== root; node = above(node)) surplus[node] += moved;
    for (let node = above(top); node !== root; node = above(node)) surplus[node] -= moved;
    inTree[leaving] = 0;
    inTree[entering] = 1;
    // From the entering arc up to the old top, the path hangs the other way round now.
    let arc = entering;
    let below = 0;
    for (let node = within; ;) {
      const old = up[node];
      const parent = node === top ? -1 : above(node);
      const own = surplus[node];
      surplus[node] = moved - below;
      up[node] = arc;
      if (node === top) return slack;
      below = own;
      arc = old;
      node = parent;
    }
  }

  /** What the sum changes by when the cut above a node opens by one rank. */
  const gainOf = (node: number) => (node === root ? 0 : tail[up[node]] === node ? surplus[node] : -surplus[node]);
  let from = 0;
  /** The best of the next few nodes whose cut from the tree shortens the sum, or -1. */
  function nextCut(careful: boolean): number {
    let found = -1;
    for (let looked = 0, candidates = 0; looked < count && (careful || candidates < CANDIDATES); looked++) {
      from = from + 1 === count ? 0 : from + 1;
      const gain = gainOf(from);
      if (gain >= 0) continue;
      candidates++;
      if (found < 0 || (careful ? up[from] < up[found] : gain < gainOf(found))) found = from;
    }
    return found;
  }
  for (let idle = 0; ;) {
    const top = nextCut(idle > PATIENCE * count);
    if (top < 0) return ranks;
    idle = exchange(top) > 0 ? 0 : idle + 1;
  }
}

type Lists = { start: Int32Array; items: Int32Array };

/** The least rank for every node, counted from the nodes that nothing enters. */
function longestPaths(count: number, head: Int32Array, out: Lists, into: Lists): Int32Array {
  const ranks = new Int32Array(count);
  const missing = Int32Array.from(ranks, (_, node) => into.start[node + 1] - into.start[node]);
  const ready = [...missing.keys()].filter((node) => missing[node] === 0);
  for (const node of ready) {
    for (let k = out.start[node]; k < out.start[node + 1]; k++) {
      const end = head[out.items[k]];
      ranks[end] = Math.max(ranks[end], ranks[node] + 1);
      if (--missing[end] === 0) ready.push(end);
    }
  }
  if (ready.length < count) throw new RangeError('A graph with a cycle has no ranks');
  return ranks;
}

/** Joins all nodes to the last one by tight arcs, and moves what is joined so that another arc becomes tight. */
function growTree(count: number, tail: Int32Array, head: Int32Array, ranks: Int32Array): Int32Array {
  const up = new Int32Array(count).fill(-1);
  const joined = new Uint8Array(count);
  joined[count - 1] = 1;
  for (let left = count - 1; left > 0;) {
    let closest = -1;
    let least = Infinity;
    for (let grown = true; grown;) {
      grown = false;
      least = Infinity;
      for (let arc = 0; arc < tail.length; arc++) {
        if (joined[tail[arc]] === joined[head[arc]]) continue;
        const slack = ranks[head[arc]] - ranks[tail[arc]] - 1;
        if (slack === 0) {
          const node = joined[tail[arc]] ? head[arc] : tail[arc];
          joined[node] = 1;
          up[node] = arc;
          left--;
          grown = true;
        } else if (slack < least) {
          least = slack;
          closest = arc;
        }
      }
    }
    if (left === 0) break;
    const way = joined[tail[closest]] ? least : -least;
    for (let node = 0; node < count; node++) if (joined[node]) ranks[node] += way;
  }
  return up;
}