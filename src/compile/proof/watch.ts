/**
 * # What seems to be the same
 *
 * To compare two loops one has to know how their variables belong together, and a step of the optimiser does not say so. But it can be
 * seen. Both programs run side by side on a few inputs, and each time they come to the head of a loop everything that is known there is
 * written down. What was the same every time is a guess: this variable of the one is always four times that of the other. A wrong guess
 * does no harm, as each of them has to be proven.
 *
 * Some loops are hardly ever come to, or never. Then both are pushed there against what they decide, as seldom as possible. What is seen
 * on such a run has never happened, but it does for a guess.
 */

import { mulberry32 } from '../../lib/property.ts';
import { blockAt, blocksOf, nodeAt, waysFrom, widthAt, type Graph } from '../graph/graph.ts';
import { operate, type Operation } from '../graph/operate.ts';
import { agree, inputsFor, run, type Run } from '../graph/run.ts';
import { shapeOf } from '../graph/shape.ts';
import { widthOf } from '../language/syntax.ts';
import { settledAt } from './stretch.ts';

/** A value of the first or the second program, or a number that it always is. */
export type Side = 0 | 1;
export type Ref = { side: Side; id: number };
export type Fact = { one: Ref; other: Ref | { value: bigint } };
/** Two places at which both programs are at the same time. */
export type Pair = readonly [number, number];

const RUNS = 60;
/** Rounds of loops that are looked at in one run. */
const ROUNDS = 40;
const PATIENCE = 3000;
/** Facts at one pair. Beyond these there are mostly chance and repetition. */
const MOST = 120;
/** Of one value, the other ways to work it out that are kept. */
const WAYS = 3;

/** Inputs on which the two do not agree, with what each makes of them. */
export type Difference = { inputs: bigint[]; runs: readonly [Run, Run] };

/** What can be worked out at a block from nothing but the merges that are settled there. */
function createPreview(graph: Graph, at: number) {
  const settled = new Set([...settledAt(graph, at), ...graph.inputs]);
  const known = new Set(settled);
  graph.nodes.forEach((node, id) => node?.op === 'number' && known.add(id));
  const steps: { id: number; op: Operation; width: number; from: number; inputs: number[] }[] = [];
  for (const block of shapeOf(graph).order) {
    for (const id of blockAt(graph, block).body) {
      const { op, type, inputs } = nodeAt(graph, id);
      if (!inputs.every((input) => known.has(input))) continue;
      known.add(id);
      steps.push({ id, op: op as Operation, width: widthOf(type), from: widthAt(graph, inputs[0]), inputs });
    }
  }
  return {
    ids: [...settled, ...steps.map(({ id }) => id)],
    /** All of it, given what was there when the block was reached. */
    read(lent: readonly bigint[]): bigint[] {
      const values = [...lent];
      for (const { id, op, width, from, inputs } of steps) values[id] = operate(op, width, inputs.map((input) => values[input]), from);
      return values;
    },
  };
}

/** Says at each decision which way to take so that a block is reached, and once it is that nothing stops. Otherwise nothing is changed. */
function createPush(graph: Graph, target: number, onPush: () => void) {
  const open = new Map(blocksOf(graph).map(([at, { end }]) => {
    const reached = new Set([at, ...waysFrom(end)]);
    for (const each of reached) for (const to of waysFrom(blockAt(graph, each).end)) reached.add(to);
    return [at, reached];
  }));
  const isDead = (at: number) => [...open.get(at)!].every((each) => waysFrom(blockAt(graph, each).end).length || blockAt(graph, each).end.kind === 'stop');
  let isThere = false;
  return (at: number, isYes: boolean): boolean => {
    isThere ||= at === target;
    const { end } = blockAt(graph, at);
    if (end.kind !== 'fork') return isYes;
    const [taken, other] = isYes ? [end.yes, end.no] : [end.no, end.yes];
    const isGood = (to: number) => (isThere || open.get(to)!.has(target)) && !isDead(to);
    if (isGood(taken) || !isGood(other)) return isYes;
    onPush();
    return !isYes;
  };
}

type Visits = { at: number; values: bigint[] }[];
/** Runs both, pushed to a pair of blocks if one is given, and writes down what was there whenever they came to one that is in a pair. */
function runBoth(graphs: readonly [Graph, Graph], pairs: readonly Pair[], inputs: readonly bigint[], target: Pair | null) {
  const visits: [Visits, Visits] = [[], []];
  let pushes = 0;
  const runs = graphs.map((graph, side) => run(graph, inputs, {
    patience: PATIENCE,
    visit(at, values) {
      if (pairs.some((pair) => pair[side] === at) && visits[side].length < ROUNDS) visits[side].push({ at, values: [...values] });
    },
    ...(target && { turn: createPush(graph, target[side], () => void pushes++) }),
  })) as [Run, Run];
  return { inputs, visits, runs, pushes };
}

/** What was there when both came to a pair of heads: the inputs, and by node the values of each program. */
export type Moment = { inputs: readonly bigint[]; values: readonly (readonly bigint[])[] };
/** Of these so many are kept for each pair. */
const MOMENTS = 6;

/**
 * Runs both. Tells where they differ, or null if the heads they come to do not belong together, or else what was the same at each pair,
 * and some moments at which it was.
 */
export function watch(graphs: readonly [Graph, Graph], pairs: readonly Pair[]): { difference: Difference } | { facts: Fact[][]; moments: Moment[][] } | null {
  const random = mulberry32(7);
  const previews = pairs.map((pair) => graphs.map((graph, side) => createPreview(graph, pair[side])));
  /** By pair and side, then by value: everything that it was. */
  const seen = previews.map((both) => both.map(({ ids }) => new Map(ids.map((id) => [id, [] as bigint[]]))));
  const counts = pairs.map(() => 0);
  const moments = pairs.map((): Moment[] => []);
  /** Writes down what was there at each pair, or only at one. Returns whether both always came to heads that belong together. */
  const learn = ({ inputs, visits: [one, other] }: ReturnType<typeof runBoth>, only?: number): boolean => {
    for (let k = 0; k < Math.min(one.length, other.length); k++) {
      const pair = pairs.findIndex((each) => each[0] === one[k].at && each[1] === other[k].at);
      if (pair < 0) return false;
      if (only !== undefined && pair !== only) continue;
      counts[pair] += 1;
      if (moments[pair].length < MOMENTS) moments[pair].push({ inputs, values: [one[k].values, other[k].values] });
      [one, other].forEach((of, side) => {
        const values = previews[pair][side].read(of[k].values);
        for (const [id, were] of seen[pair][side]) were.push(values[id]);
      });
    }
    return true;
  };
  for (let i = 0; i < RUNS; i++) {
    const inputs = i === 0 ? graphs[0].inputs.map(() => 0n) : inputsFor(graphs[0], random);
    const both = runBoth(graphs, pairs, inputs, null);
    if (!agree(...both.runs)) return { difference: { inputs, runs: both.runs } };
    if (!learn(both)) return null;
  }
  for (const [at, target] of pairs.entries()) {
    if (counts[at]) continue;
    const pushed = Array.from({ length: RUNS }, () => runBoth(graphs, pairs, inputsFor(graphs[0], random), target));
    const least = Math.min(...pushed.map(({ pushes }) => pushes));
    for (const each of pushed) if (each.pushes === least) learn(each, at);
  }
  return { facts: seen.map((both) => factsIn(graphs, both)), moments };
}

function factsIn(graphs: readonly [Graph, Graph], seen: Map<number, bigint[]>[]): Fact[] {
  const alike = new Map<string, Ref[]>();
  seen.forEach((of, side) => {
    for (const [id, were] of of) {
      const key = `${widthAt(graphs[side], id)}:${were.join()}`;
      if (!alike.has(key)) alike.set(key, []);
      alike.get(key)!.push({ side: side as Side, id });
    }
  });
  const isMerge = ({ side, id }: Ref) => nodeAt(graphs[side], id).op === 'merge';
  const found: Fact[] = [];
  for (const refs of alike.values()) {
    const were = seen[refs[0].side].get(refs[0].id)!;
    const merges = refs.filter(isMerge);
    if (were.length && were.every((value) => value === were[0])) found.push(...refs.map((one) => ({ one, other: { value: were[0] } })));
    else if (merges.length) found.push(...refs.filter((ref) => !isMerge(ref)).slice(0, WAYS).map((one) => ({ one, other: merges[0] })));
    // If more was alike than really is, two of them can still belong together when the rest has fallen away.
    found.push(...merges.flatMap((other, i) => merges.slice(i + 1).map((one) => ({ one, other }))).slice(0, MOST));
  }
  // What is said about two merges comes first, and before all that one of them has stayed what it was. The rest may follow from that.
  const weight = ({ one, other }: Fact) => (!isMerge(one) ? 3 : 'value' in other ? 0 : one.side !== other.side && one.id === other.id ? 1 : 2);
  return found.sort((a, b) => weight(a) - weight(b)).slice(0, MOST);
}
