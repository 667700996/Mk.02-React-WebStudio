/**
 * # A graph at work
 *
 * Goes from block to block with one value for each number. This is what a graph means. Whatever is proven about two graphs is a statement
 * about what happens here.
 */

import { isSigned, widthOf } from '../language/syntax.ts';
import { blockAt, blocksOf, nodeAt, START, widthAt, type Graph, type Op } from './graph.ts';
import { operate, readAs, type Operation } from './operate.ts';

/** `still going` is no answer, but the end of patience. */
export type Outcome = { kind: 'gives'; value: bigint } | { kind: 'stops' } | { kind: 'still going' };

/**
 * What an operation counts for: a rough measure of how long a processor is busy with it, so that a program that divides can be compared
 * with one that multiplies instead. To say that something is not so takes nothing, as every comparison comes both ways, and neither does
 * it to read only the lower half of a number or to take it for a longer one. A decision counts
 * for two, since a processor has to guess how it will come out and is wrong at times.
 */
const FREE: ReadonlySet<Op> = new Set(['not', 'wide', 'low']);
export const COST = (op: Op): number => (/div|mod/.test(op) ? 12 : op === 'mul' ? 3 : FREE.has(op) ? 0 : 1);

const DECIDING = 2;

export type Run = Outcome & { /** What was done in all. */ work: number };

type Options = {
  /** What may be done, and blocks that may be gone through. */
  patience?: number;
  /** Is told of each block once its merges are settled. The values are only lent. Ends the run by returning false. */
  visit?: (at: number, values: readonly bigint[]) => boolean | void;
  /** Has the last word on which way is taken. Where it says something else than the program, this is no longer a run of it. */
  turn?: (at: number, isYes: boolean) => boolean;
};

/** What is worked out in each block, ready to be gone through many times. */
function prepare(graph: Graph) {
  const values: bigint[] = [];
  graph.nodes.forEach((node, id) => {
    if (node?.op === 'number') values[id] = node.value;
  });
  const steps = new Map(blocksOf(graph).map(([at, { body }]) => [at, body.map((id) => {
    const { op, type, inputs } = nodeAt(graph, id);
    return { id, op: op as Operation, width: widthOf(type), from: inputs.length ? widthAt(graph, inputs[0]) : 0, inputs };
  })]));
  const work = new Map([...steps].map(([at, each]) => [at, each.reduce((sum, { op }) => sum + COST(op), blockAt(graph, at).end.kind === 'fork' ? DECIDING : 0)]));
  return { values, steps, work };
}
const prepared = new WeakMap<Graph, ReturnType<typeof prepare>>();

export function run(graph: Graph, inputs: readonly bigint[], { patience = 1e6, visit, turn = (_, isYes) => isYes }: Options = {}): Run {
  let ready = prepared.get(graph);
  if (!ready) prepared.set(graph, (ready = prepare(graph)));
  const values = [...ready.values];
  graph.inputs.forEach((id, i) => (values[id] = inputs[i]));
  let [at, before, work, left] = [START, -1, 0, patience];
  for (;;) {
    const { from, merges, end } = blockAt(graph, at);
    if (merges.length) {
      const way = from.indexOf(before);
      // All at once, as one may want the old value of another.
      const settled = merges.map((id) => values[nodeAt(graph, id).inputs[way]]);
      merges.forEach((id, i) => (values[id] = settled[i]));
    }
    if (visit?.(at, values) === false) return { kind: 'still going', work };
    for (const { id, op, width, from: wide, inputs: needs } of ready.steps.get(at)!) {
      values[id] = operate(op, width, needs.length === 1 ? [values[needs[0]]] : needs.map((need) => values[need]), wide);
    }
    work += ready.work.get(at)!;
    left -= ready.steps.get(at)!.length + 1;
    if (end.kind === 'give') return { kind: 'gives', value: values[end.value], work };
    if (end.kind === 'stop') return { kind: 'stops', work };
    if (left < 0) return { kind: 'still going', work };
    before = at;
    at = end.kind === 'go' ? end.to : turn(at, values[end.on] === 1n) ? end.yes : end.no;
  }
}

/** Whether two runs say the same, as far as both have come. */
export const agree = (one: Outcome, other: Outcome) =>
  one.kind === 'still going' || other.kind === 'still going' || (one.kind === other.kind && (one.kind === 'stops' || one.value === (other as { value: bigint }).value));

/**
 * Inputs that tend to bring mistakes to light: small numbers, those around the ends of a type, powers of two, those that the program itself
 * speaks of, some at random, and now and then the same as the one before.
 */
export function inputsFor(graph: Graph, random: () => number): bigint[] {
  const bits = (width: number) => (BigInt(Math.floor(random() * 2 ** 32)) << 32n | BigInt(Math.floor(random() * 2 ** 32))) & ((1n << BigInt(width)) - 1n);
  const spoken = graph.nodes.flatMap((node) => (node?.op === 'number' && node.type !== 'bool' ? [readAs(node.value, node.type)] : []));
  let before = 0n;
  return graph.inputs.map((id) => {
    const { type } = nodeAt(graph, id);
    const width = widthOf(type);
    if (random() < 0.15) return BigInt.asUintN(width, before);
    const kind = random();
    const small = BigInt(Math.floor(random() * 12));
    const value = kind < 0.15 && spoken.length ? spoken[Math.floor(random() * spoken.length)] + (small % 3n) - 1n
      : kind < 0.45 ? small
      : kind < 0.55 ? -small
      : kind < 0.65 ? (1n << BigInt(Math.floor(random() * width))) + (small % 3n) - 1n
      : kind < 0.75 && isSigned(type) ? (1n << BigInt(width - 1)) - (small % 4n) + 1n
      : bits(width) >> BigInt(Math.floor(random() * width));
    before = value;
    return BigInt.asUintN(width, value);
  });
}
