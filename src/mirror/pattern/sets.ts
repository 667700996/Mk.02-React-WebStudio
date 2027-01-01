/**
 * # Sets of characters
 *
 * `[a-z]`, `\d` and `\p{Letter}` are all sets of numbers between 0 and 0x10ffff, and most of them are made of a few long runs. So a set is
 * kept as the places where it begins and ends, one after the other. Whether a character is inside follows from how many of these edges
 * lie before it, and what is not in a set is found by adding an edge at either end or taking one away. Everything else is made from these.
 */

/** Rising numbers. With the first the set begins, with the second it is over, with the third it begins again. */
export type Edges = readonly number[];

const BEYOND = 0x110000;
export const EVERYTHING: Edges = [0, BEYOND];
export const NOTHING: Edges = [];

export const range = (from: number, to = from): Edges => [from, to + 1];

export function union(...sets: Edges[]): Edges {
  if (sets.length === 1) return sets[0];
  const runs: [number, number][] = [];
  for (const edges of sets) for (let i = 0; i < edges.length; i += 2) runs.push([edges[i], edges[i + 1]]);
  runs.sort((a, b) => a[0] - b[0]);
  const all: number[] = [];
  for (const [from, to] of runs) {
    const last = all.length - 1;
    if (last < 0 || from > all[last]) all.push(from, to);
    else if (to > all[last]) all[last] = to;
  }
  return all;
}

export function complement(edges: Edges): Edges {
  const turned = edges[0] === 0 ? edges.slice(1) : [0, ...edges];
  return turned[turned.length - 1] === BEYOND ? turned.slice(0, -1) : [...turned, BEYOND];
}

export const intersection = (a: Edges, b: Edges): Edges => complement(union(complement(a), complement(b)));

export function has(edges: ArrayLike<number>, character: number): boolean {
  let [low, high] = [0, edges.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (edges[middle] <= character) low = middle + 1;
    else high = middle;
  }
  return (low & 1) === 1;
}
