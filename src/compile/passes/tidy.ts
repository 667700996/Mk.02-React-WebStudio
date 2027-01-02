/**
 * # What nobody needs
 *
 * Every step leaves something behind: values that nobody asks for any more, blocks that nothing leads to, merges whose ways all bring the
 * same. Here it is cleared away, so that the other steps need not think of it. A value is needed if an answer or a decision is made from
 * it. Two merges that only need each other, round and round in a loop, are needed by nobody.
 */

import { blockAt, blocksOf, copyOf, nodeAt, replace, START, unlink, waysFrom, type Graph } from '../graph/graph.ts';

function dropUnreached(graph: Graph) {
  const reached = new Set([START]);
  for (const at of reached) for (const to of waysFrom(blockAt(graph, at).end)) reached.add(to);
  for (const [at, { end }] of blocksOf(graph)) {
    if (reached.has(at)) continue;
    for (const to of waysFrom(end)) if (reached.has(to)) unlink(graph, at, to);
    graph.blocks[at] = undefined;
  }
}

/** Merges that have only one value to choose from, or the same ones as another. Returns whether there were any. */
function dropMerges(graph: Graph): boolean {
  const by = new Map<number, number>();
  for (const [, block] of blocksOf(graph)) {
    const known = new Map<string, number>();
    block.merges = block.merges.filter((id) => {
      const { inputs } = nodeAt(graph, id);
      const others = [...new Set(inputs.filter((input) => input !== id))];
      const twin = known.get(inputs.join());
      if (others.length > 1 && twin === undefined) known.set(inputs.join(), id);
      else by.set(id, others.length > 1 ? twin! : others[0]);
      return !by.has(id);
    });
  }
  replace(graph, by);
  return by.size > 0;
}

function dropUnused(graph: Graph) {
  const used = new Set<number>(graph.inputs);
  for (const [, { end }] of blocksOf(graph)) if (end.kind === 'fork' || end.kind === 'give') used.add(end.kind === 'fork' ? end.on : end.value);
  for (const id of used) for (const input of nodeAt(graph, id).inputs) used.add(input);
  for (const [, block] of blocksOf(graph)) {
    block.merges = block.merges.filter((id) => used.has(id));
    block.body = block.body.filter((id) => used.has(id));
  }
  graph.nodes = graph.nodes.map((node, id) => (used.has(id) ? node : undefined));
}

/** Puts blocks together that always follow each other, and leaves out those that do nothing. Returns whether there were any. */
function dropBlocks(graph: Graph): boolean {
  let isChanged = false;
  for (const [at, block] of blocksOf(graph)) {
    if (graph.blocks[at] !== block) continue;
    for (;;) {
      const { end } = block;
      if (end.kind !== 'go' || blockAt(graph, end.to).from.length !== 1 || end.to === at) break;
      const next = blockAt(graph, end.to);
      block.body.push(...next.body);
      block.end = next.end;
      graph.blocks[end.to] = undefined;
      for (const to of waysFrom(next.end)) blockAt(graph, to).from = blockAt(graph, to).from.map((each) => (each === end.to ? at : each));
      isChanged = true;
    }
    const { end, from } = block;
    if (at === START || end.kind !== 'go' || block.body.length || block.merges.length || from.length !== 1) continue;
    const to = blockAt(graph, end.to);
    // The head of a loop is entered from one block that leads nowhere else, and two ways of one block must not meet again at once.
    if (isHead(graph, end.to) || to.from.includes(from[0])) continue;
    to.from = to.from.map((each) => (each === at ? from[0] : each));
    const before = blockAt(graph, from[0]);
    if (before.end.kind === 'fork') before.end = { ...before.end, ...(before.end.yes === at ? { yes: end.to } : { no: end.to }) };
    graph.blocks[at] = undefined;
    isChanged = true;
  }
  return isChanged;
}

/** Whether a way leads from a block back to itself. */
function isHead(graph: Graph, at: number): boolean {
  const reached = new Set(waysFrom(blockAt(graph, at).end));
  for (const each of reached) for (const to of waysFrom(blockAt(graph, each).end)) reached.add(to);
  return reached.has(at);
}

/** Decides on something rather than on its opposite, and not at all if it is known how that comes out. */
function turnForks(graph: Graph) {
  for (const [at, block] of blocksOf(graph)) {
    const { end: how } = block;
    if (how.kind === 'fork' && nodeAt(graph, how.on).op === 'number') {
      const [to, other] = nodeAt(graph, how.on).value ? [how.yes, how.no] : [how.no, how.yes];
      block.end = { kind: 'go', to };
      unlink(graph, at, other);
    }
    for (let { end } = block; end.kind === 'fork' && nodeAt(graph, end.on).op === 'not'; { end } = block) {
      block.end = { kind: 'fork', on: nodeAt(graph, end.on).inputs[0], yes: end.no, no: end.yes };
    }
  }
}

export function tidy(before: Graph): Graph {
  const graph = copyOf(before);
  turnForks(graph);
  for (let goesOn = true; goesOn;) {
    dropUnreached(graph);
    const [merges, blocks] = [dropMerges(graph), dropBlocks(graph)];
    goesOn = merges || blocks;
  }
  dropUnused(graph);
  return graph;
}
