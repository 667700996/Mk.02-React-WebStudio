/**
 * # From one cut to the next
 *
 * Loops make a program endless, so it is cut at the head of each. What lies between two cuts is a stretch without a way back: a tree of
 * decisions with values at its ends. It can be written down as terms, all ways at once. A decision that two ways share is asked only once
 * and stands outside, which is also what an optimiser makes of it when it puts a choice in the place of a branch.
 */

import { widthOf } from '../language/syntax.ts';
import { blockAt, blocksOf, nodeAt, waysFrom, type Graph } from '../graph/graph.ts';
import type { Operation } from '../graph/operate.ts';
import { shapeOf } from '../graph/shape.ts';
import type { Term, Terms } from './terms.ts';

/** What the merges hold that were settled before. */
export type State = ReadonlyMap<number, Term>;
export type Reader = (id: number) => Term;

export type Stretch = {
  /** What a value is, as far as it can be known here. */
  read: Reader;
  /** The cuts that it can come to. */
  cuts: number[];
  /** When it comes to a cut, and how the values are read once it is there. */
  reaches: (cut: number) => Term;
  arrive: (cut: number) => Reader;
  /** When an answer is given and which, and when everything stops, anywhere or in one block. */
  gives: { when: Term; value: Term } | null;
  stops: (at?: number) => Term;
};

/** Reads values by working them out again from the merges, which is as good as remembering them. */
function createReader(graph: Graph, terms: Terms, mergeAt: Reader, inputs: readonly Term[]): Reader {
  const known = new Map<number, Term>(graph.inputs.map((id, i) => [id, inputs[i]]));
  const read = (id: number): Term => {
    let found = known.get(id);
    if (found !== undefined) return found;
    const { op, type, value, inputs: needs } = nodeAt(graph, id);
    found = op === 'number' ? terms.number(value, widthOf(type)) : op === 'merge' ? mergeAt(id) : terms.apply(op as Operation, widthOf(type), needs.map(read));
    known.set(id, found);
    return found;
  };
  return read;
}

export function stretchFrom(graph: Graph, terms: Terms, start: number, cuts: ReadonlySet<number>, inputs: readonly Term[], state: State): Stretch {
  const { ruler, home } = shapeOf(graph);
  const inside = new Set([start]);
  const ends = new Set<number>();
  for (const at of inside) for (const to of waysFrom(blockAt(graph, at).end)) (cuts.has(to) ? ends : inside).add(to);

  /**
   * Follows all ways from a block. `edge` and `end` say what is found where one of them is over, null if it does not count, and nothing if
   * it goes on.
   */
  function follow(from: number, edge: (from: number, to: number) => Term | null | undefined, end: (at: number) => Term | null): Term | null {
    const done = new Map<number, Term | null>();
    const step = (at: number, to: number): Term | null => {
      const found = edge(at, to);
      return found !== undefined ? found : cuts.has(to) ? null : visit(to);
    };
    const visit = (at: number): Term | null => {
      let found = done.get(at);
      if (found !== undefined) return found;
      const how = blockAt(graph, at).end;
      if (how.kind === 'go') found = step(at, how.to);
      else if (how.kind !== 'fork') found = end(at);
      else {
        const [yes, no] = [step(at, how.yes), step(at, how.no)];
        found = yes === null ? no : no === null ? yes : terms.apply('choose', terms.widthOf(yes), [read(how.on), yes, no]);
      }
      done.set(at, found);
      return found;
    };
    return visit(from);
  }
  /** What a merge gets on the ways that lead to it from here. */
  const merged = (id: number, at: number, from: number): Term => {
    const { from: ways } = blockAt(graph, at);
    const found = follow(from, (one, to) => (to === at ? read(nodeAt(graph, id).inputs[ways.indexOf(one)]) : undefined), () => null);
    if (found === null) throw new Error('A merge was asked for to which no way leads.');
    return found;
  };
  const read = createReader(graph, terms, (id) => {
    const at = home[id];
    return state.get(id) ?? merged(id, at, inside.has(ruler[at]) ? ruler[at] : start);
  }, inputs);

  const [never, always] = [terms.number(0n, 1), terms.number(1n, 1)];
  const when = (edge: (to: number) => Term | undefined, end: (kind: string, at: number) => Term): Term =>
    follow(start, (_, to) => edge(to) ?? (cuts.has(to) ? never : undefined), (at) => end(blockAt(graph, at).end.kind, at))!;
  const given = follow(start, () => undefined, (at) => {
    const { end } = blockAt(graph, at);
    return end.kind === 'give' ? read(end.value) : null;
  });
  return {
    read,
    cuts: [...ends],
    reaches: (cut) => when((to) => (to === cut ? always : undefined), () => never),
    arrive: (cut) => {
      const { merges } = blockAt(graph, cut);
      return createReader(graph, terms, (id) => (merges.includes(id) ? merged(id, cut, start) : read(id)), inputs);
    },
    gives: given === null ? null : { when: when(() => undefined, (kind) => (kind === 'give' ? always : never)), value: given },
    stops: (only) => when(() => undefined, (kind, at) => (kind === 'stop' && (only === undefined || at === only) ? always : never)),
  };
}

/** All merges that are settled whenever a block is reached. */
export const settledAt = (graph: Graph, at: number): number[] => {
  const { rules } = shapeOf(graph);
  return blocksOf(graph).flatMap(([block, { merges }]) => (merges.length && rules(block, at) ? merges : []));
};
