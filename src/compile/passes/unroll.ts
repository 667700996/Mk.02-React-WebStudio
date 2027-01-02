/**
 * # Every round written out
 *
 * If it is known how often a loop goes round, and that is not often, its rounds can stand one behind the other. Then there is nothing to
 * count and nothing to decide any more, and much of what depends on the number of the round is known as well. How many rounds there are
 * is not worked out with a formula. The loop is run for as long as what it decides by is known.
 */

import { blockAt, copyOf, nodeAt, replace, waysFrom, type Graph, type Node } from '../graph/graph.ts';
import { operate, type Operation } from '../graph/operate.ts';
import { shapeOf, type Loop } from '../graph/shape.ts';
import { widthOf } from '../language/syntax.ts';

const MOST_ROUNDS = 64;
/** Operations that the rounds may have together. */
const MOST_WORK = 400;

/** How many rounds there are, or null if that depends on what goes in, or if it is left from anywhere but its head. */
function roundsOf(graph: Graph, { head, before, blocks }: Loop): number | null {
  const { from, merges, body, end } = blockAt(graph, head);
  if (end.kind !== 'fork') return null;
  for (const at of blocks) {
    const { end: how } = blockAt(graph, at);
    if (how.kind === 'give' || how.kind === 'stop' || (at !== head && waysFrom(how).some((to) => !blocks.has(to)))) return null;
  }
  const { order } = shapeOf(graph);
  const inside = order.filter((at) => blocks.has(at) && at !== head).flatMap((at) => blockAt(graph, at).body);
  const enters = from.indexOf(before);
  let values = new Map<number, bigint>();
  const at = (id: number) => (nodeAt(graph, id).op === 'number' ? nodeAt(graph, id).value : values.get(id));
  const workOut = (ids: readonly number[]) => {
    for (const id of ids) {
      const { op, type, inputs } = nodeAt(graph, id);
      const known = inputs.map(at);
      if (!known.includes(undefined)) values.set(id, operate(op as Operation, widthOf(type), known as bigint[], widthOf(nodeAt(graph, inputs[0]).type)));
    }
  };
  let next = merges.map((id) => at(nodeAt(graph, id).inputs[enters]));
  for (let round = 0; round <= MOST_ROUNDS; round++) {
    values = new Map(merges.flatMap((id, i) => (next[i] === undefined ? [] : [[id, next[i]] as [number, bigint]])));
    workOut(body);
    const goes = at(end.on);
    if (goes === undefined) return null;
    if (!blocks.has(goes ? end.yes : end.no)) return round;
    workOut(inside);
    next = merges.map((id) => at(nodeAt(graph, id).inputs[1 - enters]));
  }
  return null;
}

/** `stands` says which blocks of the new graph are where the old one is at the head of a loop. */
export type Unrolled = { graph: Graph; stands: Map<number, number>; rounds: { site: Node['site']; count: number }[] };

/** Writes out the innermost loop for which that is worth it, or gives back null. */
export function unroll(before: Graph): Unrolled | null {
  const { loops, order } = shapeOf(before);
  for (const loop of loops) {
    // The inner ones come first, and a loop is only taken once there is none left in it.
    if (loops.some((other) => other !== loop && loop.blocks.has(other.head))) continue;
    const count = roundsOf(before, loop);
    const size = [...loop.blocks].reduce((sum, at) => sum + blockAt(before, at).body.length, 0);
    if (count === null || count * size > MOST_WORK) continue;
    return writeOut(before, loop, count, order.filter((at) => loop.blocks.has(at)));
  }
  return null;
}

function writeOut(before: Graph, { head, before: outside, back, blocks }: Loop, count: number, order: readonly number[]): Unrolled {
  const graph = copyOf(before);
  const stands = new Map<number, number>();
  const old = blockAt(before, head);
  const enters = old.from.indexOf(outside);
  const leaves = waysFrom(old.end).find((to) => !blocks.has(to))!;
  /** What each value is in the round that is being written. At the head it comes from the round before. */
  let now = new Map<number, number>();
  let arrives = old.merges.map((id) => nodeAt(before, id).inputs[enters]);
  let last = outside;
  for (let round = 0; round <= count; round++) {
    now = new Map(old.merges.map((id, i) => [id, arrives[i]]));
    const own = (id: number) => now.get(id) ?? id;
    const places = new Map(order.map((at, i) => [at, graph.blocks.length + i]));
    // In the last round only the head is left, which finds that it is over.
    for (const at of round < count ? order : [head]) {
      const { from, merges, body, end } = blockAt(before, at);
      const copy = (id: number) => {
        graph.nodes.push({ ...nodeAt(before, id) });
        now.set(id, graph.nodes.length - 1);
        return graph.nodes.length - 1;
      };
      const made = { merges: at === head ? [] : merges.map(copy), body: body.map(copy) };
      for (const id of [...made.merges, ...made.body]) graph.nodes[id] = { ...nodeAt(graph, id), inputs: nodeAt(graph, id).inputs.map(own) };
      graph.blocks.push({
        from: at === head ? [last] : from.map((each) => places.get(each)!),
        ...made,
        end: at === head ? { kind: 'go', to: round < count ? places.get(waysFrom(old.end).find((to) => blocks.has(to))!)! : leaves }
          : end.kind === 'fork' ? { ...end, on: own(end.on), yes: places.get(end.yes)!, no: places.get(end.no)! }
          : { kind: 'go', to: end.kind === 'go' && end.to !== head ? places.get(end.to)! : -1 },
      });
    }
    stands.set(places.get(head)!, head);
    blockAt(graph, last).end = { kind: 'go', to: places.get(head)! };
    last = round < count ? places.get(back)! : places.get(head)!;
    arrives = old.merges.map((id) => own(nodeAt(before, id).inputs[1 - enters]));
  }
  blockAt(graph, leaves).from = blockAt(graph, leaves).from.map((each) => (each === head ? last : each));
  for (const at of blocks) graph.blocks[at] = undefined;
  // Outside, a value of the loop is the one that it had when it was over.
  replace(graph, new Map([...now].filter(([id, by]) => id !== by)));
  return { graph, stands, rounds: [{ site: nodeAt(before, old.end.kind === 'fork' ? old.end.on : old.merges[0]).site, count }] };
}
