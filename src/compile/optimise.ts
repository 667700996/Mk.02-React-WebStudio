/**
 * # Step by step
 *
 * The optimiser as a row of steps. Each takes a whole program and gives back another, and none of them is believed: before and after are
 * handed to somebody who knows nothing about the step and has to find out whether they are the same.
 */

import type { Span } from '../ground/text/reading.ts';
import { blocksOf, nodeAt, type Graph } from './graph/graph.ts';
import { COST } from './graph/run.ts';
import { divideFaster } from './passes/divide.ts';
import { flatten } from './passes/flatten.ts';
import { hoist } from './passes/hoist.ts';
import { settleKnown } from './passes/known.ts';
import { reduce } from './passes/reduce.ts';
import { tidy } from './passes/tidy.ts';
import { unroll } from './passes/unroll.ts';
import { compare, type Sameness } from './proof/same.ts';
import { applyRules, type Tool } from './rules/apply.ts';
import { bookTools } from './rules/book.ts';

/** What was done at some place in the text. */
export type Deed = { what: string; site: Span };
export type Kind = 'own' | 'known' | 'rules' | 'unroll' | 'flatten' | 'hoist' | 'reduce' | 'divide';
/** Two programs that have to be the same. `stands` names the heads of loops in the second that are others in the first. */
type Link = { one: Graph; other: Graph; stands?: ReadonlyMap<number, number> };
/** What was done to a program. `links` lead from the one before to the one after, and the step is right if each of them holds. */
export type Step = { kind: Kind; before: Graph; after: Graph; links: Link[]; deeds: Deed[] };

const PLAN: readonly Kind[] = ['own', 'known', 'rules', 'unroll', 'known', 'rules', 'flatten', 'rules', 'hoist', 'reduce', 'rules', 'divide', 'rules', 'hoist'];
/** A loop within a loop takes a step for each. */
const MOST_UNROLLED = 8;

const deedsFor = (nodes: readonly { site: Span }[], what: string): Deed[] => nodes.map(({ site }) => ({ what, site }));
/** How much there is of a program, if everything is counted once. */
const sizeOf = (graph: Graph) => blocksOf(graph).reduce((sum, [, { merges, body }]) => sum + 1 + merges.length + body.reduce((work, id) => work + COST(nodeAt(graph, id).op), 0), 0);

/** What a step itself leaves behind, before it is tidied up. */
type Taken = { made: Graph; stands?: ReadonlyMap<number, number>; deeds: Deed[] };
function take(kind: Kind, before: Graph, own: readonly Tool[]): Taken | null {
  switch (kind) {
    case 'own':
    case 'rules': {
      if (kind === 'own' && !own.length) return null;
      const { graph, uses } = applyRules(before, kind === 'own' ? own : bookTools());
      if (kind === 'own' && !uses.some(({ rule }) => own.some(({ text }) => text === rule))) return null;
      return uses.length ? { made: graph, deeds: uses.map(({ rule, site }) => ({ what: rule, site })) } : null;
    }
    case 'known': {
      const made = settleKnown(before);
      return sizeOf(tidy(made)) < sizeOf(before) ? { made, deeds: [] } : null;
    }
    case 'unroll': {
      const found = unroll(before);
      return found && { made: found.graph, stands: found.stands, deeds: found.rounds.map(({ site, count }) => ({ what: `${count} rounds`, site })) };
    }
    case 'flatten': {
      const { graph, flat } = flatten(before);
      return flat.length ? { made: graph, deeds: deedsFor(flat, 'a choice') } : null;
    }
    case 'hoist': {
      const { graph, moved } = hoist(before);
      return moved.length ? { made: graph, deeds: deedsFor(moved, 'moved out') } : null;
    }
    case 'reduce': {
      const { graph, reduced } = reduce(before);
      return reduced.length ? { made: graph, deeds: deedsFor(reduced, 'added up') } : null;
    }
    case 'divide': {
      const { graph, faster } = divideFaster(before);
      return faster.length ? { made: graph, deeds: deedsFor(faster, 'multiplied') } : null;
    }
  }
}

/**
 * All steps that change anything, one after the other. `own` are rules of the visitor, which come before everything else. If a rule only
 * put something in another way, that is counted to the next step, as the program has not become better by it.
 */
export function* optimise(first: Graph, own: readonly Tool[] = []): Generator<Step> {
  let before = first;
  /** What the steps work on. It is the same as `before`, or only another way to say it. */
  let current = first;
  for (const kind of PLAN) {
    for (let times = 0; times < (kind === 'unroll' ? MOST_UNROLLED : 1); times++) {
      const taken = take(kind, current, own);
      if (!taken) break;
      const after = tidy(taken.made);
      const isBetter = kind !== 'rules' || sizeOf(after) < sizeOf(current);
      // Loops that were written out are known by where they stood in the very program that this was done to.
      const links: Link[] = taken.stands
        ? [...(before === current ? [] : [{ one: before, other: current }]), { one: current, other: taken.made, stands: taken.stands }, { one: taken.made, other: after }]
        : [{ one: before, other: after }];
      if (isBetter) yield { kind, before, after, links, deeds: taken.deeds };
      current = after;
      if (isBetter) before = after;
    }
  }
}

/** Whether a step has left the program what it was. */
export function prove({ links }: Step): Sameness {
  let all: Sameness = { kind: 'same', asked: 0, steps: 0, facts: [] };
  for (const { one, other, stands } of links) {
    const next = compare(one, other, stands);
    if (next.kind !== 'same') return next;
    all = { ...next, asked: all.asked + next.asked, steps: all.steps + next.steps };
  }
  return all;
}
