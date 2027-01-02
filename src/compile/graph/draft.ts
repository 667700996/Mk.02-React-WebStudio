/**
 * # A graph in the making
 *
 * Keeps the block that is being filled, and for each variable the value that was given to it last. Where ways come together that have
 * given a variable different values, a merge stands for all of them. At the head of a loop one way in is missing until the loop has been
 * gone through, so there everything that is going to change gets a merge at once.
 */

import { TextError, type Span } from '../../ground/text/reading.ts';
import type { Type } from '../language/syntax.ts';
import { addNode, addNumber, blockAt, nodeAt, type Graph, type Op } from './graph.ts';
import { bitsOf } from './operate.ts';

/** More is no function that anyone wrote for this page, or one that puts others into itself over and over. */
const MOST_NODES = 3000;

export type Variable = { name: string; type: Type; canChange: boolean };
type Values = ReadonlyMap<Variable, number>;
/** A place where a block goes on or ends, and what the variables hold there. */
export type Spot = { at: number; values: Values };

export type Draft = ReturnType<typeof createDraft>;

export function createDraft(name: string, result: Type) {
  const graph: Graph = { name, inputs: [], result, nodes: [], blocks: [] };
  /** Null where nothing ever comes, as after a `return`. */
  let here: Spot | null = null;

  function open(arrivals: readonly Spot[], site: Span, changes: (variable: Variable) => boolean = () => false): Spot {
    const merges: number[] = [];
    const values = new Map(arrivals[0]?.values);
    for (const [variable, id] of values) {
      // What only one of the ways has made cannot be named any more.
      if (arrivals.some((each) => !each.values.has(variable))) values.delete(variable);
      else if (changes(variable) || arrivals.some((each) => each.values.get(variable) !== id)) {
        const inputs = arrivals.map((each) => each.values.get(variable)!);
        const merge = addNode(graph, { op: 'merge', type: variable.type, inputs, value: 0n, name: variable.name, site });
        merges.push(merge);
        values.set(variable, merge);
      }
    }
    graph.blocks.push({ from: arrivals.map(({ at }) => at), merges, body: [], end: { kind: 'stop' } });
    return { at: graph.blocks.length - 1, values };
  }

  return {
    graph,
    here: () => here,
    /** Goes on writing there. */
    turn: (spot: Spot | null) => void (here = spot),
    begin: (site: Span) => void (here = open([], site)),

    /** Goes on where all of these ways come together, if there are any. */
    join(arrivals: readonly Spot[], site: Span) {
      here = arrivals.length ? open(arrivals, site) : null;
      for (const { at } of arrivals) blockAt(graph, at).end = { kind: 'go', to: here!.at };
    },
    /** Two blocks, one for each answer, with no other way into them. */
    fork(on: number, site: Span): [yes: Spot, no: Spot] {
      const before = here!;
      const [yes, no] = [open([before], site), open([before], site)];
      blockAt(graph, before.at).end = { kind: 'fork', on, yes: yes.at, no: no.at };
      return [yes, no];
    },
    /** Begins a loop. What comes back is for closing it, with all the ways that lead back to its head. */
    loop(site: Span, changes: (variable: Variable) => boolean): (arrivals: readonly Spot[]) => void {
      const before = here!;
      const head = open([before], site, changes);
      blockAt(graph, before.at).end = { kind: 'go', to: head.at };
      here = head;
      return (arrivals) => {
        this.join(arrivals, site);
        if (!here) return;
        const { at, values } = here;
        blockAt(graph, at).end = { kind: 'go', to: head.at };
        blockAt(graph, head.at).from.push(at);
        for (const [variable, id] of head.values) {
          if (blockAt(graph, head.at).merges.includes(id)) nodeAt(graph, id).inputs.push(values.get(variable)!);
        }
      };
    },
    end(how: { kind: 'give'; value: number } | { kind: 'stop' }) {
      blockAt(graph, here!.at).end = how;
      here = null;
    },

    make(op: Op, type: Type, inputs: number[], site: Span): number {
      if (graph.nodes.length > MOST_NODES) throw new TextError('With this the function becomes longer than this page can look into.', site);
      const id = addNode(graph, { op, type, inputs, value: 0n, name: null, site });
      blockAt(graph, here!.at).body.push(id);
      return id;
    },
    number: (value: bigint, type: Type, site: Span) => addNumber(graph, bitsOf(value, type), type, site),
    input(variable: Variable, site: Span): number {
      const id = addNode(graph, { op: 'input', type: variable.type, inputs: [], value: 0n, name: variable.name, site });
      graph.inputs.push(id);
      return id;
    },

    read: (variable: Variable): number => here!.values.get(variable)!,
    write(variable: Variable, id: number) {
      const node = nodeAt(graph, id);
      if (node.name === null && node.op !== 'number') graph.nodes[id] = { ...node, name: variable.name };
      here = { at: here!.at, values: new Map(here!.values).set(variable, id) };
    },
  };
}
