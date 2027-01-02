/**
 * # What is known already
 *
 * Some values are the same in every run, and some ways are never taken. Each of the two can be the reason for the other: a way is never
 * taken because a value is known, and the value is known because nothing else can reach it. So both are worked out together, after Wegman
 * and Zadeck. At first it is taken that nothing ever runs and everything is known, and that is given up only where something speaks
 * against it.
 */

import { addNumber, blockAt, blocksOf, copyOf, nodeAt, replace, START, unlink, waysFrom, type Graph } from '../graph/graph.ts';
import { operate, type Operation } from '../graph/operate.ts';
import { shapeOf } from '../graph/shape.ts';
import { widthOf } from '../language/syntax.ts';

/** Not looked at yet, a number, or different from time to time. */
type Known = bigint | null | undefined;

export function settleKnown(before: Graph): Graph {
  const { order } = shapeOf(before);
  const known: Known[] = [];
  const taken = new Set<string>();
  const reached = new Set([START]);
  before.nodes.forEach((node, id) => {
    if (node?.op === 'number') known[id] = node.value;
    if (node?.op === 'input') known[id] = null;
  });
  let isChanged = true;
  const learn = (id: number, value: Known) => {
    // What was different once stays so.
    if (value === undefined || known[id] === null || known[id] === value) return;
    known[id] = known[id] === undefined ? value : null;
    isChanged = true;
  };
  while (isChanged) {
    isChanged = false;
    for (const at of order) {
      if (!reached.has(at)) continue;
      const { from, merges, body, end } = blockAt(before, at);
      for (const id of merges) from.forEach((way, i) => taken.has(`${way}>${at}`) && learn(id, known[nodeAt(before, id).inputs[i]]));
      for (const id of body) {
        const { op, type, inputs } = nodeAt(before, id);
        const values = inputs.map((input) => known[input]);
        if (values.includes(undefined)) continue;
        learn(id, values.includes(null) ? null : operate(op as Operation, widthOf(type), values as bigint[], widthOf(nodeAt(before, inputs[0]).type)));
      }
      const on = end.kind === 'fork' ? known[end.on] : null;
      const ways = end.kind === 'fork' && typeof on === 'bigint' ? [on ? end.yes : end.no] : on === undefined ? [] : waysFrom(end);
      for (const to of ways) {
        if (taken.has(`${at}>${to}`)) continue;
        taken.add(`${at}>${to}`);
        reached.add(to);
        isChanged = true;
      }
    }
  }

  const graph = copyOf(before);
  const by = new Map<number, number>();
  for (const [at, block] of blocksOf(graph)) {
    if (!reached.has(at)) continue;
    const isOpen = (id: number) => {
      const value = known[id];
      if (typeof value !== 'bigint') return true;
      const { type, site } = nodeAt(graph, id);
      by.set(id, addNumber(graph, value, type, site));
      return false;
    };
    block.merges = block.merges.filter(isOpen);
    block.body = block.body.filter(isOpen);
    const { end } = block;
    if (end.kind !== 'fork' || (taken.has(`${at}>${end.yes}`) && taken.has(`${at}>${end.no}`))) continue;
    const [to, other] = taken.has(`${at}>${end.yes}`) ? [end.yes, end.no] : [end.no, end.yes];
    block.end = { kind: 'go', to };
    unlink(graph, at, other);
  }
  replace(graph, by);
  return graph;
}
