/**
 * # Two programs, cut into stretches
 *
 * Both are cut at the heads of their loops, and it is settled which head belongs to which. An optimiser may write out a loop or find that
 * it never goes round. Then the first program has a loop that the second has not, and what becomes of that is settled here as well.
 */

import type { Effort } from '../../decide/sat/asker.ts';
import { blockAt, copyOf, START, unlink, widthAt, type Graph } from '../graph/graph.ts';
import { shapeOf } from '../graph/shape.ts';
import { createTerms } from './terms.ts';
import type { Pair } from './watch.ts';

/** For one pair of programs, to look for a proof and to look for a difference. Most need less than a hundredth of it. */
const EFFORT = 12_000_000;

const headsOf = (graph: Graph) => shapeOf(graph).loops.map(({ head }) => head);

/**
 * Loops of the first program that the second has lost can only be the same if they never went round. So the way back leads to a place of
 * its own instead, and it has to be shown that nobody ever comes there.
 */
function openLoops(given: Graph, kept: ReadonlySet<number>): { graph: Graph; lost: ReadonlySet<number> } {
  const graph = copyOf(given);
  const lost = new Set<number>();
  for (const { head, back } of shapeOf(given).loops) {
    if (kept.has(head)) continue;
    unlink(graph, back, head);
    graph.blocks.push({ from: [back], merges: [], body: [], end: { kind: 'stop' } });
    const nowhere = graph.blocks.length - 1;
    lost.add(nowhere);
    const { end } = blockAt(graph, back);
    const turn = (to: number) => (to === head ? nowhere : to);
    if (end.kind === 'go') blockAt(graph, back).end = { kind: 'go', to: nowhere };
    if (end.kind === 'fork') blockAt(graph, back).end = { ...end, yes: turn(end.yes), no: turn(end.no) };
  }
  return lost.size ? { graph, lost } : { graph: given, lost };
}

export function createCase(given: readonly [Graph, Graph], stands: ReadonlyMap<number, number> = new Map()) {
  const terms = createTerms();
  /** A head of the second program belongs to the one with its number, unless it stands for another. */
  const pairs: Pair[] = [[START, START], ...[...new Set([...headsOf(given[1]), ...stands.keys()])].map((at): Pair => [stands.get(at) ?? at, at])];
  const { graph: first, lost } = openLoops(given[0], new Set(pairs.map(([one]) => one)));
  const graphs = [first, given[1]] as const;
  const heads = graphs.map(headsOf);
  const cuts = graphs.map((_, side) => new Set([...heads[side], ...pairs.slice(1).map((pair) => pair[side])]));
  const inputs = graphs[0].inputs.map((id) => terms.variable(widthAt(graphs[0], id)));
  const effort = (): Effort => ({ left: EFFORT });
  return { given, graphs, terms, pairs, cuts, inputs, lost, toProve: effort(), toFind: effort() };
}
export type Case = ReturnType<typeof createCase>;
