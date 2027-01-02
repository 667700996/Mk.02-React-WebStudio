/**
 * # A choice instead of a branch
 *
 * Where two ways part only to come together again at once, and hardly anything happens on them, both can be gone at the same time. Then
 * one of the two results is taken. A processor likes that better, as it need not guess which way it will be.
 */

import { addNode, blockAt, blocksOf, copyOf, nodeAt, replace, type Graph, type Node } from '../graph/graph.ts';
import { COST } from '../graph/run.ts';

/** What may be done for nothing, if the other way would have been taken. It is what a decision costs. */
const MOST = 2;

export function flatten(before: Graph): { graph: Graph; flat: Node[] } {
  const graph = copyOf(before);
  const flat: Node[] = [];
  const by = new Map<number, number>();
  for (const [at, block] of blocksOf(graph)) {
    if (graph.blocks[at] !== block) continue;
    for (let { end } = block; end.kind === 'fork'; { end } = block) {
      // A way either leads straight to where both meet, or through one block that serves nothing else.
      const sides = [end.yes, end.no].map((to) => {
        const { from, merges, body, end: next } = blockAt(graph, to);
        return from.length === 1 && !merges.length && next.kind === 'go' ? { way: to, to: next.to, body } : { way: at, to, body: [] };
      });
      const [yes, no] = sides;
      const meets = yes.to;
      if (meets !== no.to || meets === at || blockAt(graph, meets).from.length !== 2) break;
      if (sides.some((side) => side.body.reduce((sum, id) => sum + COST(nodeAt(graph, id).op), 0) > MOST)) break;
      const body = sides.flatMap((side) => side.body);
      const after = blockAt(graph, meets);
      block.body.push(...body);
      for (const id of after.merges) {
        const { type, name, site, inputs } = nodeAt(graph, id);
        const chosen = addNode(graph, { op: 'choose', type, inputs: [end.on, ...sides.map(({ way }) => inputs[after.from.indexOf(way)])], value: 0n, name, site });
        block.body.push(chosen);
        by.set(id, chosen);
        flat.push(nodeAt(graph, chosen));
      }
      if (!after.merges.length) flat.push(nodeAt(graph, end.on));
      block.body.push(...after.body);
      block.end = after.end;
      for (const gone of [...sides.map(({ way }) => way).filter((way) => way !== at), meets]) graph.blocks[gone] = undefined;
      for (const [, { from }] of blocksOf(graph)) from.forEach((each, i) => each === meets && (from[i] = at));
    }
  }
  replace(graph, by);
  return { graph, flat };
}
