/**
 * # Where two programs part
 *
 * That a proof fails does not say that the programs differ. Somebody has to come up with an input. What random numbers miss, such as one
 * number out of four billion, is searched for: both programs are followed from their beginning through more and more stretches, with the
 * inputs left open, until there is a way on which they end differently. Before that, the numbers are tried that the programs name themselves.
 * What is found is run, and only what happens there counts.
 */

import { createAsker } from '../../decide/sat/asker.ts';
import { createGates } from '../../decide/sat/gates.ts';
import { mulberry32 } from '../../lib/property.ts';
import { nodeAt, START, widthAt, type Graph } from '../graph/graph.ts';
import { bitsOf, readAs } from '../graph/operate.ts';
import { agree, inputsFor, run, type Run } from '../graph/run.ts';
import { createWiring } from './bits.ts';
import type { Case } from './case.ts';
import { settledAt, stretchFrom, type State } from './stretch.ts';
import type { Term, Terms } from './terms.ts';
import type { Difference } from './watch.ts';

/** Stretches that are followed one after the other, all in all, and contradictions for one question. */
const MOST = 24;
const CONFLICTS = 4000;
/** Equations in one question that are tried on their own. */
const RARE = 12;
/** Runs with a number that an equation names. */
const TRIES = 8;
const CLAUSES = 400_000;
const PATIENCE = 200_000;

const both = (graphs: readonly [Graph, Graph], inputs: readonly bigint[]) => graphs.map((graph) => run(graph, inputs, { patience: PATIENCE })) as [Run, Run];

/** A way through the heads of loops, when it is taken, and what the merges hold at its end. */
type Trail = { pair: readonly [number, number]; when: Term; states: readonly [State, State] };

/** What is equal only once in a while is where random numbers fail and where two programs often part. */
const equationsIn = (terms: Terms, term: Term): { equation: Term; zero: Term }[] => terms.partsOf(term).flatMap((part) => {
  const entry = terms.entry(part);
  return entry.kind === 'apply' && entry.op === 'eq' ? [{ equation: part, zero: entry.args[0] }] : [];
});

/** Many an equation says outright what an input is. With that, and with anything for the others, both are run to their ends. */
export function namedIn({ given, terms, inputs }: Case, questions: Iterable<Term>): Difference | null {
  const random = mulberry32(11);
  const tried = new Set<Term>();
  for (const question of questions) {
    for (const { zero } of equationsIn(terms, question)) {
      if (tried.has(zero)) continue;
      tried.add(zero);
      const i = inputs.findIndex((input) => terms.variablesOf(zero).has(input));
      if (i < 0 || terms.widthOf(inputs[i]) !== terms.widthOf(zero)) continue;
      // If it is the input and a number, and nothing else, this is the only one for which it holds.
      const value = BigInt.asUintN(terms.widthOf(zero), -terms.createReading(() => 0n)(zero));
      const put = terms.createSwap(new Map([[inputs[i], terms.number(value, terms.widthOf(zero))]]));
      if (terms.numberIn(put(zero)) !== 0n) continue;
      for (let k = 0; k < TRIES; k++) {
        const found = (k < 2 ? inputs.map(() => BigInt(k)) : inputsFor(given[0], random)).with(i, value);
        const runs = both(given, found);
        if (!agree(...runs)) return { inputs: found, runs };
      }
    }
  }
  return null;
}

/** Inputs on which the two are not the same, if there are any within reach. */
export function partOf({ graphs, given, terms, pairs, cuts, inputs, toFind }: Case): Difference | null {
  const gates = createGates();
  const wiring = createWiring(gates, terms);
  const asker = createAsker(gates, CONFLICTS, toFind);
  const and = (...args: Term[]) => args.reduce((a, b) => terms.apply('and', 1, [a, b]));
  const not = (a: Term) => terms.apply('not', 1, [a]);
  /** Where the search gives up, each of them is tried on its own. */
  const isPossible = (question: Term): boolean => {
    const wire = wiring.literalOf(question);
    const verdict = asker.ask([wire]);
    if (verdict !== 'unknown') return verdict === 'possible';
    return equationsIn(terms, question).slice(0, RARE).some(({ equation }) => asker.ask([wiring.literalOf(equation), wire]) === 'possible');
  };
  const never = terms.number(0n, 1);
  const trails: Trail[] = [{ pair: [START, START], when: terms.number(1n, 1), states: [new Map(), new Map()] }];
  for (let i = 0; i < Math.min(trails.length, MOST) && toFind.left > 0 && gates.formula().clauses.length < CLAUSES; i++) {
    const { pair, when, states } = trails[i];
    const [one, other] = graphs.map((graph, side) => stretchFrom(graph, terms, pair[side], cuts[side], inputs, states[side]));
    const [mine, yours] = [one.gives, other.gives];
    const ends = [
      and(one.stops(), not(other.stops())), and(other.stops(), not(one.stops())),
      and(mine?.when ?? never, not(yours?.when ?? never)), and(yours?.when ?? never, not(mine?.when ?? never)),
      mine && yours ? and(mine.when, yours.when, not(terms.apply('eq', 1, [mine.value, yours.value]))) : never,
    ];
    for (const end of ends) {
      const question = and(when, end);
      if (terms.numberIn(question) === 0n) continue;
      if (!isPossible(question)) continue;
      const found = inputs.map((input) => wiring.numberFrom(input, asker.holds));
      const runs = both(given, found);
      if (!agree(...runs)) return { inputs: found, runs };
    }
    for (const next of pairs.slice(1)) {
      if (!one.cuts.includes(next[0]) || !other.cuts.includes(next[1])) continue;
      const comes = and(when, one.reaches(next[0]), other.reaches(next[1]));
      if (terms.numberIn(comes) === 0n || asker.ask([wiring.literalOf(comes)]) !== 'possible') continue;
      const arrived = [one, other].map((stretch, side) => {
        const read = stretch.arrive(next[side]);
        return new Map(settledAt(graphs[side], next[side]).map((id) => [id, read(id)]));
      }) as State[] as [State, State];
      trails.push({ pair: next, when: comes, states: arrived });
    }
  }
  return null;
}

/** Numbers that are easy to look at and at which something often goes wrong. */
const SMALL = [0n, 1n, -1n, 2n, 3n, 8n, 31n, 32n, 63n, 64n];
/** Work that the two may do on those. */
const WORK = 2_000_000;

/** A difference with nothing but small numbers, the smallest first, or null. */
function smallOne(graphs: readonly [Graph, Graph]): Difference | null {
  const { inputs } = graphs[0];
  /** For each input those that its type has. */
  const choices = inputs.map((id) => nodeAt(graphs[0], id).type).map((type) => SMALL.filter((value) => readAs(bitsOf(value, type), type) === value));
  let all: number[][] = inputs.length > 3 ? [] : [[]];
  for (const { length } of choices) all = all.flatMap((row) => Array.from({ length }, (_, place) => [...row, place]));
  const sizeOf = (row: number[]) => row.reduce((sum, place) => sum + place, 0);
  let work = 0;
  for (const row of all.sort((a, b) => sizeOf(a) - sizeOf(b))) {
    const values = row.map((place, i) => BigInt.asUintN(widthAt(graphs[0], inputs[i]), choices[i][place]));
    const runs = both(graphs, values);
    if (!agree(...runs)) return { inputs: values, runs };
    work += runs[0].work + runs[1].work;
    if (work > WORK) break;
  }
  return null;
}

/** The same difference with numbers that are easier to look at, as far as there are any. */
export function simplest(graphs: readonly [Graph, Graph], found: Difference): Difference {
  let best = smallOne(graphs) ?? found;
  const size = (value: bigint) => (value < 0n ? -2n * value : 2n * value);
  for (let isBetter = true; isBetter;) {
    isBetter = false;
    for (const [i, id] of graphs[0].inputs.entries()) {
      const { type } = nodeAt(graphs[0], id);
      const now = readAs(best.inputs[i], type);
      // First the smallest, then ever smaller steps towards zero.
      const steps = Array.from({ length: now.toString(2).length }, (_, place) => now - now / (1n << BigInt(place)));
      for (const next of [0n, 1n, -1n, 2n, 3n, 5n, 10n, ...steps, now - (now < 0n ? -1n : 1n)]) {
        const value = BigInt.asUintN(widthAt(graphs[0], id), next);
        if (size(readAs(value, type)) >= size(now)) continue;
        const inputs = best.inputs.with(i, value);
        const runs = both(graphs, inputs);
        if (agree(...runs)) continue;
        best = { inputs, runs };
        isBetter = true;
        break;
      }
    }
  }
  return best;
}
