/**
 * # Out of the loop
 *
 * What comes to the same in every round is worked out once, in front of the loop. Hardly any operation can do harm by being done where it
 * would not have been. So for most of them nothing has to be asked but whether they depend on anything that changes inside.
 */

import { blockAt, copyOf, isHarmless, nodeAt, type Graph, type Node } from '../graph/graph.ts';
import { shapeOf } from '../graph/shape.ts';

export function hoist(before: Graph): { graph: Graph; moved: Node[] } {
  const { order, loops, home } = shapeOf(before);
  const graph = copyOf(before);
  const at = [...home];
  const moved = new Set<number>();
  // From the innermost loop outwards, so that something can go a long way.
  for (const { blocks, before: outside } of loops) {
    for (const block of order.filter((each) => blocks.has(each))) {
      blockAt(graph, block).body = blockAt(graph, block).body.filter((id) => {
        if (!isHarmless(graph, id) || nodeAt(graph, id).inputs.some((input) => blocks.has(at[input]) && nodeAt(graph, input).op !== 'number')) return true;
        blockAt(graph, outside).body.push(id);
        at[id] = outside;
        moved.add(id);
        return false;
      });
    }
  }
  return { graph, moved: [...moved].map((id) => nodeAt(graph, id)) };
}
