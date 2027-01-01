/**
 * # Who touches whom
 *
 * An undirected graph in three flat arrays: the neighbours of every node, one list after another, the place where each list begins, and
 * the weight of every link. The lists come out in ascending order without a comparison sort, since dealing the links out twice, first by
 * one end and then by the other, sorts them. Two links between the same pair become one that carries both weights. A link from a node to
 * itself says nothing about where the node belongs, and is dropped.
 */

export type Graph = {
  count: number;
  /** The neighbours of node i stand in `ends` from start[i] up to start[i + 1]. */
  start: Int32Array;
  ends: Int32Array;
  weights: Float64Array;
};

/** `pairs` holds two node numbers for every link, `weights` one number, or 1 for all of them. */
export function graphOf(count: number, pairs: ArrayLike<number>, weights?: ArrayLike<number>): Graph {
  const links = pairs.length >> 1;
  const place = new Int32Array(count + 1);
  for (let k = 0; k < pairs.length; k++) {
    if (!(pairs[k] >= 0 && pairs[k] < count)) throw new RangeError(`Link ${k >> 1} names node ${pairs[k]} of ${count}`);
    place[pairs[k] + 1]++;
  }
  for (let i = 0; i < count; i++) place[i + 1] += place[i];
  // Every link counts twice, once from each end: half h runs from pairs[h] to pairs[h ^ 1].
  const byEnd = new Int32Array(links * 2);
  const next = place.slice();
  for (let h = 0; h < links * 2; h++) byEnd[next[pairs[h ^ 1]]++] = h;
  const sorted = new Int32Array(links * 2);
  next.set(place);
  for (const h of byEnd) sorted[next[pairs[h]]++] = h;
  const start = new Int32Array(count + 1);
  const ends = new Int32Array(links * 2);
  const sums = new Float64Array(links * 2);
  let used = 0;
  for (let i = 0; i < count; i++) {
    for (let k = place[i]; k < place[i + 1]; k++) {
      const end = pairs[sorted[k] ^ 1];
      if (end === i) continue;
      if (used === start[i] || ends[used - 1] !== end) ends[used++] = end;
      sums[used - 1] += weights ? weights[sorted[k] >> 1] : 1;
    }
    start[i + 1] = used;
  }
  return { count, start, ends: ends.slice(0, used), weights: sums.slice(0, used) };
}

export const degreeOf = ({ start }: Graph, node: number) => start[node + 1] - start[node];
/** The connected parts, numbered by their first nodes, and the part of every node. */
export function componentsOf({ count, start, ends }: Graph): { parts: number; of: Int32Array } {
  const of = new Int32Array(count).fill(-1);
  const reached = new Int32Array(count);
  let parts = 0;
  for (let first = 0; first < count; first++) {
    if (of[first] >= 0) continue;
    let left = 1;
    reached[0] = first;
    of[first] = parts;
    while (left > 0) {
      const node = reached[--left];
      for (let k = start[node]; k < start[node + 1]; k++) {
        if (of[ends[k]] >= 0) continue;
        of[ends[k]] = parts;
        reached[left++] = ends[k];
      }
    }
    parts++;
  }
  return { parts, of };
}

/** Each connected part as a graph of its own, with the numbers its nodes had in the whole. */
export function splitGraph(graph: Graph): { graph: Graph; nodes: Int32Array }[] {
  const { parts, of } = componentsOf(graph);
  const sizes = new Int32Array(parts);
  const within = Int32Array.from(of, (part) => sizes[part]++);
  const members = Array.from(sizes, (size) => new Int32Array(size));
  of.forEach((part, node) => (members[part][within[node]] = node));
  return members.map((nodes) => {
    const start = new Int32Array(nodes.length + 1);
    nodes.forEach((node, i) => (start[i + 1] = start[i] + degreeOf(graph, node)));
    const ends = new Int32Array(start[nodes.length]);
    const weights = new Float64Array(ends.length);
    nodes.forEach((node, i) => {
      weights.set(graph.weights.subarray(graph.start[node], graph.start[node + 1]), start[i]);
      for (let k = graph.start[node], to = start[i]; k < graph.start[node + 1]; k++) ends[to++] = within[graph.ends[k]];
    });
    return { graph: { count: nodes.length, start, ends, weights }, nodes };
  });
}

/** The arcs, or whatever `keys` has an entry for, sorted into one list per key: list k runs from start[k] up to start[k + 1]. */
export function listsBy(count: number, keys: Int32Array): { start: Int32Array; items: Int32Array } {
  const start = new Int32Array(count + 1);
  for (const key of keys) start[key + 1]++;
  for (let key = 0; key < count; key++) start[key + 1] += start[key];
  const next = start.slice();
  const items = new Int32Array(keys.length);
  for (let i = 0; i < keys.length; i++) items[next[keys[i]]++] = i;
  return { start, items };
}