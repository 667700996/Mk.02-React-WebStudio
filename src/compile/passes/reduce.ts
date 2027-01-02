/**
 * # Adding instead of multiplying
 *
 * A counter that goes up by the same amount in every round takes its multiples with it: they go up by the same multiple of that amount.
 * So a product with the counter in it becomes a variable of its own that is added to. What the amount is need not be known, as long as it
 * does not change inside the loop.
 */

import { addNode, blockAt, copyOf, nodeAt, replace, type Graph, type Node } from '../graph/graph.ts';
import { shapeOf } from '../graph/shape.ts';

export function reduce(before: Graph): { graph: Graph; reduced: Node[] } {
  const { loops, home } = shapeOf(before);
  const graph = copyOf(before);
  const reduced: Node[] = [];
  const by = new Map<number, number>();
  for (const { head, before: outside, blocks } of loops) {
    const { from, merges } = blockAt(graph, head);
    const [enters, returns] = [from.indexOf(outside), from.findIndex((each) => each !== outside)];
    const isFixed = (id: number) => nodeAt(before, id).op === 'number' || !blocks.has(home[id]);
    for (const counter of [...merges]) {
      const { inputs, op } = graph.nodes[counter] ?? {};
      if (op !== 'merge' || home[counter] !== head) continue;
      const [start, next] = [inputs![enters], inputs![returns]];
      const counting = nodeAt(graph, next);
      const step = counting.op === 'add' ? counting.inputs.find((id) => id !== counter) : undefined;
      if (step === undefined || !counting.inputs.includes(counter) || !isFixed(step)) continue;
      for (const at of blocks) {
        for (const id of blockAt(before, at).body) {
          const product = nodeAt(before, id);
          const factor = product.op === 'mul' && product.inputs.includes(counter) ? product.inputs.find((each) => each !== counter) : undefined;
          if (factor === undefined || !isFixed(factor) || by.has(id)) continue;
          const put = (op: Node['op'], inputs: number[], where: number, name: string | null = null): number => {
            const made = addNode(graph, { ...product, op, inputs, name });
            blockAt(graph, where).body.push(made);
            return made;
          };
          const [first, more] = [put('mul', [start, factor], outside), put('mul', [step, factor], outside)];
          const follower = addNode(graph, { ...product, op: 'merge', inputs: [], name: product.name ?? nodeAt(before, counter).name });
          const last = addNode(graph, { ...product, op: 'add', inputs: [follower, more], name: null });
          const { body } = blockAt(graph, home[next]);
          body.splice(body.indexOf(next) + 1, 0, last);
          const ways: number[] = [];
          ways[enters] = first;
          ways[returns] = last;
          graph.nodes[follower] = { ...nodeAt(graph, follower), inputs: ways };
          blockAt(graph, head).merges.push(follower);
          by.set(id, follower);
          reduced.push(product);
        }
      }
    }
  }
  for (const id of by.keys()) for (const block of graph.blocks) if (block) block.body = block.body.filter((each) => each !== id);
  replace(graph, by);
  return { graph, reduced };
}
