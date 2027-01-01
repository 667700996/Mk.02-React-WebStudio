/**
 * # The same graph from further away
 *
 * A large graph is folded into a smaller one that has the same shape. Every node looks for the unpaired neighbour it is tied to most
 * strongly, and the two become one node with the mass of both. Ties go to the lighter neighbour, which keeps the masses even. A hub with
 * a thousand leaves can pair with one of them only, so where pairing stalls whole stars are drawn together instead. Nothing gets lost:
 * masses add up, links that fall together add their weights, and what was connected stays connected.
 */

import type { Random } from '../../lib/property.ts';
import { degreeOf, graphOf, type Graph } from './graph.ts';

export type Level = {
  graph: Graph;
  /** How many of the original nodes each node stands for. */
  masses: Float64Array;
  /** The node of the next coarser level that each node went into. */
  parent: Int32Array | null;
};

/** Pairing counts as stalled when more than this share of the nodes is left. */
const STALLED = 0.75;

/** Folds `level` once, and notes in it where its nodes went. */
export function coarsen(level: Level, random: Random): Level {
  const { graph, masses } = level;
  let { parent, count } = pairUp(graph, masses, random);
  if (count > STALLED * graph.count) ({ parent, count } = gatherStars(graph));
  level.parent = parent;
  const merged = new Float64Array(count);
  const pairs = new Int32Array(graph.ends.length);
  const weights = new Float64Array(graph.ends.length >> 1);
  let links = 0;
  for (let i = 0; i < graph.count; i++) {
    merged[parent[i]] += masses[i];
    for (let k = graph.start[i]; k < graph.start[i + 1]; k++) {
      if (graph.ends[k] < i) continue;
      pairs[links * 2] = parent[i];
      pairs[links * 2 + 1] = parent[graph.ends[k]];
      weights[links++] = graph.weights[k];
    }
  }
  return { graph: graphOf(count, pairs, weights), masses: merged, parent: null };
}

function pairUp({ count: nodes, start, ends, weights }: Graph, masses: Float64Array, random: Random) {
  const parent = new Int32Array(nodes).fill(-1);
  let count = 0;
  for (const node of shuffled(nodes, random)) {
    if (parent[node] >= 0) continue;
    let partner = node;
    let strongest = 0;
    for (let k = start[node]; k < start[node + 1]; k++) {
      const end = ends[k];
      if (parent[end] >= 0 || weights[k] < strongest) continue;
      if (weights[k] === strongest && masses[end] >= masses[partner]) continue;
      partner = end;
      strongest = weights[k];
    }
    parent[node] = parent[partner] = count++;
  }
  return { parent, count };
}

/** From the busiest node down, each one that is still free takes all its free neighbours. */
function gatherStars(graph: Graph) {
  const parent = new Int32Array(graph.count).fill(-1);
  const busiest = Int32Array.from(parent, (_, i) => i).sort((a, b) => degreeOf(graph, b) - degreeOf(graph, a) || a - b);
  let count = 0;
  for (const node of busiest) {
    if (parent[node] >= 0) continue;
    parent[node] = count;
    for (let k = graph.start[node]; k < graph.start[node + 1]; k++) {
      if (parent[graph.ends[k]] < 0) parent[graph.ends[k]] = count;
    }
    count++;
  }
  return { parent, count };
}

function shuffled(count: number, random: Random): Int32Array {
  const order = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const j = Math.floor(random() * (i + 1));
    order[i] = order[j];
    order[j] = i;
  }
  return order;
}