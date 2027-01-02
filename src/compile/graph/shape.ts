/**
 * # Loops and what comes before what
 *
 * A block *rules* another if every way to the second leads through the first. So a value may be used wherever its block rules. A way that
 * leads back to a block that rules it closes a loop. Both are found with the iteration of Cooper, Harvey and Kennedy: each block looks at
 * those that lead to it and asks for the nearest that rules all of them, until nobody changes their mind.
 */

import { blockAt, blocksOf, START, waysFrom, type Graph } from './graph.ts';

export type Loop = { head: number; /** From where it goes back to the head. */ back: number; /** From where it is entered. */ before: number; blocks: Set<number>; /** How many loops it stands in, with itself. */ depth: number };

export type Shape = {
  /** The blocks that can be reached, each after those it can be reached from, apart from the ways that close a loop. */
  order: number[];
  /** By block: the nearest other one that rules it. The first has itself. */
  ruler: number[];
  rules: (one: number, other: number) => boolean;
  /** Inner loops come first. */
  loops: Loop[];
  /** By block: how many loops it stands in. */
  depth: number[];
  /** By node: the block it is made in. Numbers and inputs are there from the start. */
  home: number[];
};

function orderOf(graph: Graph): number[] {
  const seen = new Set([START]);
  const done: number[] = [];
  const open = [{ at: START, ways: waysFrom(blockAt(graph, START).end) }];
  while (open.length) {
    const last = open[open.length - 1];
    const next = last.ways.pop();
    if (next === undefined) done.push(open.pop()!.at);
    else if (!seen.has(next)) {
      seen.add(next);
      open.push({ at: next, ways: waysFrom(blockAt(graph, next).end) });
    }
  }
  return done.reverse();
}

function work(graph: Graph): Shape {
  const order = orderOf(graph);
  const place: number[] = [];
  order.forEach((at, i) => (place[at] = i));
  const ruler: number[] = [];
  ruler[START] = START;
  const meet = (one: number, other: number): number => {
    while (one !== other) {
      if (place[one] > place[other]) one = ruler[one];
      else other = ruler[other];
    }
    return one;
  };
  for (let isChanged = true; isChanged;) {
    isChanged = false;
    for (const at of order.slice(1)) {
      const known = blockAt(graph, at).from.filter((from) => ruler[from] !== undefined);
      const nearest = known.reduce(meet);
      isChanged ||= ruler[at] !== nearest;
      ruler[at] = nearest;
    }
  }
  const rules = (one: number, other: number) => {
    while (place[other] > place[one]) other = ruler[other];
    return one === other;
  };

  const loops: Loop[] = [];
  const depth: number[] = [];
  for (const at of order) depth[at] = 0;
  for (const head of order) {
    const { from } = blockAt(graph, head);
    const back = from.find((each) => place[each] !== undefined && rules(head, each));
    if (back === undefined) continue;
    const blocks = new Set([head, back]);
    for (const at of blocks) if (at !== head) for (const each of blockAt(graph, at).from) blocks.add(each);
    for (const at of blocks) depth[at] += 1;
    loops.unshift({ head, back, before: from.find((each) => each !== back)!, blocks, depth: depth[head] });
  }

  const home: number[] = [];
  for (const [at, { merges, body }] of blocksOf(graph)) for (const id of [...merges, ...body]) home[id] = at;
  for (const [id, node] of graph.nodes.entries()) if (node && home[id] === undefined) home[id] = START;
  return { order, ruler, rules, loops: loops.sort((a, b) => b.depth - a.depth), depth, home };
}

const known = new WeakMap<Graph, Shape>();
/** Of a graph that is no longer changed. */
export function shapeOf(graph: Graph): Shape {
  let found = known.get(graph);
  if (!found) known.set(graph, (found = work(graph)));
  return found;
}
