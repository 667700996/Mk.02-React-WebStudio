/**
 * # A program as a graph
 *
 * Every value is made once and never changes, so its number can stand for it wherever it is used. Values live in blocks, which are gone
 * through from top to bottom. A block ends by going on to another, by choosing between two, by giving the answer or by stopping for good.
 * Where several ways lead into one block, a *merge* takes the value that belongs to the way that was taken. A variable that changes in a
 * loop is nothing but a merge at its head.
 *
 * A step of the optimiser never alters a graph, but makes another one, in which values and blocks that are still there keep their numbers.
 */

import type { Span } from '../../ground/text/reading.ts';
import { widthOf, type Type } from '../language/syntax.ts';
import type { Operation } from './operate.ts';

export type Op = Operation | 'number' | 'input' | 'merge';

export type Node = {
  op: Op;
  type: Type;
  /** For a merge one for each way into its block, in the order of `from`. */
  inputs: number[];
  /** Of a number. */
  value: bigint;
  /** What the text calls it, if it has a name there, and where it was asked for. */
  name: string | null;
  site: Span;
};

export type End =
  | { kind: 'go'; to: number }
  | { kind: 'fork'; on: number; yes: number; no: number }
  | { kind: 'give'; value: number }
  | { kind: 'stop' };

export type Block = { from: number[]; merges: number[]; body: number[]; end: End };

export type Graph = {
  name: string;
  inputs: number[];
  result: Type;
  /** By number. What was taken out leaves a gap. Numbers and inputs are in no block. */
  nodes: (Node | undefined)[];
  /** The first is where everything begins. The head of a loop has two ways in: one from outside that leads nowhere else, and one from within. */
  blocks: (Block | undefined)[];
};

export const START = 0;

/** A graph that can be changed without harm to the one it was made from. */
export const copyOf = (graph: Graph): Graph => ({
  ...graph,
  nodes: [...graph.nodes],
  blocks: graph.blocks.map((block) => block && { from: [...block.from], merges: [...block.merges], body: [...block.body], end: block.end }),
});

export const nodeAt = (graph: Graph, id: number): Node => graph.nodes[id]!;
export const blockAt = (graph: Graph, at: number): Block => graph.blocks[at]!;
export const blocksOf = (graph: Graph): [at: number, block: Block][] => graph.blocks.flatMap((block, at) => (block ? [[at, block] as [number, Block]] : []));
export const widthAt = (graph: Graph, id: number) => widthOf(nodeAt(graph, id).type);

export const waysFrom = (end: End): number[] => (end.kind === 'go' ? [end.to] : end.kind === 'fork' ? [end.yes, end.no] : []);

/** A division may only be worked out where it was, as long as nobody knows that it is not one by zero. All else does no harm anywhere. */
export const isHarmless = (graph: Graph, id: number): boolean => {
  const { op, inputs } = nodeAt(graph, id);
  return !/div|mod/.test(op) || Boolean(nodeAt(graph, inputs[1]).value);
};

export function addNode(graph: Graph, node: Node): number {
  graph.nodes.push(node);
  return graph.nodes.length - 1;
}
/** The one node for a number of this type. */
export function addNumber(graph: Graph, value: bigint, type: Type, site: Span): number {
  const found = graph.nodes.findIndex((node) => node?.op === 'number' && node.value === value && node.type === type);
  return found >= 0 ? found : addNode(graph, { op: 'number', type, inputs: [], value, name: null, site });
}

/** Puts other values in the place of some, wherever they are used. What is replaced may itself be replaced by something that is. */
export function replace(graph: Graph, by: ReadonlyMap<number, number>) {
  if (!by.size) return;
  const final = (id: number): number => {
    let at = id;
    while (by.has(at)) at = by.get(at)!;
    return at;
  };
  graph.nodes.forEach((node, id) => {
    if (node?.inputs.some((input) => by.has(input))) graph.nodes[id] = { ...node, inputs: node.inputs.map(final) };
  });
  for (const [, block] of blocksOf(graph)) {
    const { end } = block;
    if (end.kind === 'fork') block.end = { ...end, on: final(end.on) };
    if (end.kind === 'give') block.end = { ...end, value: final(end.value) };
  }
}

/** Takes one way into a block away, and with it what the merges had for it. */
export function unlink(graph: Graph, from: number, to: number) {
  const block = blockAt(graph, to);
  const way = block.from.indexOf(from);
  block.from.splice(way, 1);
  for (const id of block.merges) graph.nodes[id] = { ...nodeAt(graph, id), inputs: nodeAt(graph, id).inputs.toSpliced(way, 1) };
}
