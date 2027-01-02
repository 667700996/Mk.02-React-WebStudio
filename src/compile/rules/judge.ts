/**
 * # A rule on trial
 *
 * Often a rule is right for some types only. Halving by a shift is right for numbers without a sign and wrong for those with one. So each
 * rule is tried for every type by itself, and both of its sides have to be the same for every number there is.
 *
 * A condition on a known number may leave few of them, such as the powers of two. Then all that are left are found, it is proven that
 * there are no others, and each is tried alone. That a product is a shift is hard to see while the number is open, and plain once it is
 * not.
 */

import { createAsker, refute } from '../../decide/sat/asker.ts';
import { createGates } from '../../decide/sat/gates.ts';
import { buildExpression } from '../graph/build.ts';
import { addNode, copyOf, nodeAt, START, widthAt, type Graph } from '../graph/graph.ts';
import type { Expression, NumberType, Type } from '../language/syntax.ts';
import { createWiring } from '../proof/bits.ts';
import { compare, type Sameness } from '../proof/same.ts';
import { stretchFrom } from '../proof/stretch.ts';
import { createTerms } from '../proof/terms.ts';
import { faultFor, formOf, inputsOf, type Reading } from './rule.ts';

/** What is found about a rule for one type. It may also say nothing at all: no number meets its condition, or it cannot be written for it. */
export type Ruling = Sameness | { kind: 'never' } | { kind: 'unfit'; complaint: string };

/** Cases that are gone through one by one. Two places in a number of 64 bits that stay in it together make about two thousand. */
const MOST_CASES = 2200;
const CONFLICTS = 20_000;

/** All values of the names in capitals for which the condition holds, or null if there are too many. */
function casesOf(when: Graph, fixed: readonly number[]): bigint[][] | null {
  const terms = createTerms();
  const inputs = when.inputs.map((id) => terms.variable(widthAt(when, id)));
  const { gives } = stretchFrom(when, terms, START, new Set(), inputs, new Map());
  const gates = createGates();
  const wiring = createWiring(gates, terms);
  const asker = createAsker(gates, CONFLICTS);
  const words = fixed.map((i) => wiring.wordOf(inputs[i]));
  gates.require(wiring.literalOf(gives!.value));
  const found: bigint[][] = [];
  for (;;) {
    const verdict = asker.ask([]);
    // The smallest come first, so that a mistake shows in numbers that are easy to look at.
    const inOrder = () => found.sort((a, b) => Number(a.find((value, i) => value !== b[i])! - b.find((value, i) => value !== a[i])!));
    if (verdict === 'impossible') return refute(gates.formula(), CONFLICTS) === null ? null : inOrder();
    if (verdict === 'unknown' || found.length === MOST_CASES) return null;
    found.push(fixed.map((i) => wiring.numberFrom(inputs[i], asker.holds)));
    // Not this one again.
    gates.require(...words.flat().map((l) => l ^ Number(asker.holds(l))));
  }
}

/** A graph in which some inputs are numbers that are known. */
const withNumbers = (graph: Graph, known: ReadonlyMap<number, bigint>): Graph => {
  const fixed = copyOf(graph);
  graph.inputs.forEach((id, i) => {
    if (known.has(i)) fixed.nodes[id] = { ...nodeAt(graph, id), op: 'number', value: known.get(i)! };
  });
  // It is still an input to whoever calls it, so that answers can be told for all names.
  const inputs = graph.inputs.map((id, i) => (known.has(i) ? addNode(fixed, { ...nodeAt(graph, id) }) : id));
  return { ...fixed, inputs };
};

/** Both sides with the condition in them. Where it does not hold nothing is claimed, so there they are made the same. */
function guarded({ rule, names }: Reading, type: NumberType, result: Type): [Graph, Graph] {
  const nowhere = { at: 0, end: 0 };
  const nothing: Expression = result === 'bool' ? { kind: 'truth', value: false, ...nowhere } : { kind: 'number', value: 0n, ...nowhere };
  const side = (yes: Expression) => buildExpression({ kind: 'if', condition: rule.when!, yes, no: nothing, ...nowhere }, inputsOf(names, type), result, type);
  return [side(rule.from), side(rule.to)];
}

/** Whether a rule is right for a type, for every number there is. */
export function judge(reading: Reading, type: NumberType): Ruling {
  const fault = faultFor(reading, type);
  if (fault) return { kind: 'unfit', complaint: fault.message };
  const { from, to, when, fixed } = formOf(reading, type);
  if (!when) return compare(from, to);
  const places = fixed.flatMap((is, i) => (is ? [i] : []));
  const cases = casesOf(when, places);
  if (!cases) return compare(...guarded(reading, type, from.result));
  if (!cases.length) return { kind: 'never' };
  let [asked, steps] = [0, 0];
  for (const values of cases) {
    const verdict = compare(...([from, to].map((side) => withNumbers(side, new Map(places.map((i, k) => [i, values[k]])))) as [Graph, Graph]));
    if (verdict.kind === 'different') return { ...verdict, inputs: verdict.inputs.map((value, i) => (places.includes(i) ? values[places.indexOf(i)] : value)) };
    if (verdict.kind === 'open') return verdict;
    asked += verdict.asked;
    steps += verdict.steps;
  }
  return { kind: 'same', asked, steps, facts: [] };
}
