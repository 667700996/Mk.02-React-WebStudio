/**
 * # A map from distances
 *
 * A list of the distances between towns is enough to draw the map. This is classical scaling, by Torgerson: the squared distances are
 * centred, and the strongest directions of the resulting matrix are the axes. Here the towns are the nodes of a small graph and a
 * distance is the number of links on the shortest way. No forces are involved, so there is no wrong turn to take. A strip comes out
 * without a twist and a ring as a ring, and the layout of a large graph begins with the right shape instead of having to find it.
 */

import type { Random } from '../../lib/property.ts';
import type { Graph } from './graph.ts';

/** Turns of the power iteration. Directions it cannot tell apart by then are equally good axes. */
const TURNS = 40;
/** Nodes with the same ways to all others would share a place. In links. */
const JITTER = 0.2;

/** Three coordinates for each node of a connected graph, of which the first `dimensions` are in use. */
export function scaledDown(graph: Graph, dimensions: 2 | 3, random: Random): Float64Array<ArrayBuffer> {
  const { count } = graph;
  const products = centredProducts(graph);
  const places = new Float64Array(count * 3);
  const axes: Float64Array[] = [];
  for (let axis = 0; axis < dimensions; axis++) {
    let direction = new Float64Array(count).map(() => random() - 0.5);
    let strength = 0;
    for (let turn = 0; turn < TURNS; turn++) {
      const next = direction.map((_, i) => {
        let sum = 0;
        for (let j = 0; j < count; j++) sum += products[i * count + j] * direction[j];
        return sum;
      });
      for (const earlier of axes) {
        const shared = earlier.reduce((sum, own, i) => sum + own * next[i], 0);
        for (let i = 0; i < count; i++) next[i] -= shared * earlier[i];
      }
      strength = Math.sqrt(next.reduce((sum, own) => sum + own * own, 0));
      if (strength < 1e-9) break;
      direction = next.map((own) => own / strength);
    }
    axes.push(direction);
    for (let i = 0; i < count; i++) places[i * 3 + axis] = direction[i] * Math.sqrt(strength) + JITTER * (random() - 0.5);
  }
  return places;
}

/** The inner products of the places around their middle, as the distances imply them. */
function centredProducts({ count, start, ends }: Graph): Float64Array {
  const squares = new Float64Array(count * count);
  const means = new Float64Array(count);
  const reached = new Int32Array(count);
  const far = new Int32Array(count);
  let mean = 0;
  for (let from = 0; from < count; from++) {
    far.fill(-1);
    far[from] = 0;
    reached[0] = from;
    for (let next = 0, used = 1; next < used; next++) {
      const node = reached[next];
      squares[from * count + node] = far[node] ** 2;
      means[from] += far[node] ** 2 / count;
      for (let k = start[node]; k < start[node + 1]; k++) {
        if (far[ends[k]] >= 0) continue;
        far[ends[k]] = far[node] + 1;
        reached[used++] = ends[k];
      }
    }
    mean += means[from] / count;
  }
  return squares.map((square, at) => (means[Math.floor(at / count)] + means[at % count] - mean - square) / 2);
}