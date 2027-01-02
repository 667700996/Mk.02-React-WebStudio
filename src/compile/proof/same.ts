/**
 * # Whether two programs are the same
 *
 * For every input, both must give the same answer, or both stop, or both go on for ever. Nothing is known about how the second was made
 * from the first, and nothing needs to be: whoever made it may have made a mistake.
 *
 * Both are cut at the heads of their loops. For each cut there are facts, such as that two variables are equal there. The facts are
 * guesses at first. Then it is asked of every stretch between two cuts: if the facts hold where it begins, do they hold where it ends,
 * and do both programs come to the same end? A fact for which that fails is dropped, and everything that leaned on it is asked again. If
 * in the end both always take the same way with what is left, then by induction they do so for ever.
 *
 * Most of it is settled by writing both down alike. The rest is searched, and every proof of the search has to pass two checkers.
 *
 * From something impossible anything would follow. So before a proof counts, all that it takes for given is held against moments at which
 * both programs really were there.
 */

import { createAsker } from '../../decide/sat/asker.ts';
import { createGates } from '../../decide/sat/gates.ts';
import { nodeAt, widthAt, type Graph } from '../graph/graph.ts';
import { namedIn, partOf, simplest } from './apart.ts';
import { createWiring } from './bits.ts';
import { createCase, type Case } from './case.ts';
import { ask, CONFLICTS, createProver, same } from './prover.ts';
import { settledAt, stretchFrom, type Reader, type Stretch } from './stretch.ts';
import type { Term, Terms } from './terms.ts';
import { watch, type Difference, type Fact, type Moment, type Pair, type Ref } from './watch.ts';

export type Sameness =
  /** `asked` things had to be searched for, with so many steps of proof in all. `facts` are those that the induction rests on, at each pair of cuts. */
  | { kind: 'same'; asked: number; steps: number; facts: { pair: Pair; facts: Fact[] }[] }
  | ({ kind: 'different' } & Difference)
  | { kind: 'open' };

/** What both programs are at a cut, if the facts hold. `given` is what the facts say beyond putting one value in the place of another. */
type Scene = { stretches: readonly [Stretch, Stretch]; given: Term[]; states: readonly ReadonlyMap<number, Term>[] };
/** A case along with somebody who remembers what was proven about it. */
type Inquired = Case & { prover: ReturnType<typeof createProver> };
/** Something that has to be so: a fact at another cut, or that both come to the same end. */
type Goal = { holds: Term; fact: { at: number; fact: Fact } | null };

const implies = (terms: Terms, a: Term, b: Term) => terms.apply('or', 1, [terms.apply('not', 1, [a]), b]);

/** Begins at a pair of cuts with any values at all that fit the facts. */
function sceneAt({ graphs, terms, cuts, inputs }: Case, pair: Pair, facts: readonly Fact[]): Scene {
  const states = graphs.map((graph, side) => new Map(settledAt(graph, pair[side]).map((id) => [id, terms.variable(widthAt(graph, id))])));
  const open = (swap: (term: Term) => Term) => graphs.map((graph, side) =>
    stretchFrom(graph, terms, pair[side], cuts[side], inputs, new Map([...states[side]].map(([id, term]) => [id, swap(term)])))) as [Stretch, Stretch];
  /** What each variable is, now that the facts tie it to others. */
  let known = new Map<Term, Term>();
  const given: [Term, Term][] = [];
  const first = open((term) => term);
  const own = new Set(states.flatMap((state) => [...state.values()]));
  for (const { one, other } of facts) {
    const swap = terms.createSwap(known);
    const sides = [one, other].map((ref) => swap('id' in ref ? first[ref.side].read(ref.id) : terms.number(ref.value, widthAt(graphs[one.side], one.id))));
    if (sides[0] === sides[1]) continue;
    const at = sides.findIndex((term, i) => own.has(term) && !terms.variablesOf(sides[1 - i]).has(term));
    if (at < 0) given.push([sides[0], sides[1]]);
    else {
      const put = terms.createSwap(new Map([[sides[at], sides[1 - at]]]));
      known = new Map([...[...known].map(([variable, term]) => [variable, put(term)] as const), [sides[at], sides[1 - at]]]);
    }
  }
  const swap = terms.createSwap(known);
  return { states, stretches: open(swap), given: given.map(([a, b]) => same(terms, swap(a), swap(b))).filter((term) => terms.numberIn(term) !== 1n) };
}

const readRef = (terms: Terms, readers: readonly Reader[], ref: Fact['other'], width: number) => ('id' in ref ? readers[ref.side](ref.id) : terms.number(ref.value, width));

/** Everything that has to be so at the end of a stretch. */
function* goalsOf({ graphs, terms, pairs, cuts, lost }: Case, { stretches: [one, other] }: Scene, facts: readonly (readonly Fact[])[]): Generator<Goal> {
  const goal = (holds: Term): Goal => ({ holds, fact: null });
  for (const cut of cuts[0]) {
    const there = pairs.flatMap((pair, at) => (at && pair[0] === cut && other.cuts.includes(pair[1]) ? [{ at, when: other.reaches(pair[1]) }] : []));
    const comes = one.cuts.includes(cut) ? one.reaches(cut) : terms.number(0n, 1);
    yield goal(same(terms, comes, there.map(({ when }) => when).reduce((a, b) => terms.apply('or', 1, [a, b]), terms.number(0n, 1))));
    if (!one.cuts.includes(cut)) continue;
    for (const { at, when } of there) {
      const readers = [one.arrive(cut), other.arrive(pairs[at][1])];
      for (const fact of facts[at]) {
        const width = widthAt(graphs[fact.one.side], fact.one.id);
        yield { holds: implies(terms, when, same(terms, readRef(terms, readers, fact.one, width), readRef(terms, readers, fact.other, width))), fact: { at, fact } };
      }
    }
  }
  for (const at of lost) yield goal(terms.apply('not', 1, [one.stops(at)]));
  yield goal(same(terms, one.stops(), other.stops()));
  const [when, then] = [one, other].map(({ gives }) => gives?.when ?? terms.number(0n, 1));
  yield goal(same(terms, when, then));
  if (one.gives && other.gives) yield goal(implies(terms, when, same(terms, one.gives.value, other.gives.value)));
}

/**
 * Drops facts until none is left that could fail. Returns whether the ends agree with those that stay, or 'hasty' if they do not and a
 * fact was given up that was only hard to prove. Many a guess is true, hard, and of no use. So that is how it goes unless `isPatient`.
 */
function settle(it: Inquired, facts: Fact[][], isPatient: boolean): boolean | 'hasty' {
  const { terms, pairs } = it;
  const waiting = new Set(pairs.keys());
  let isHasty = false;
  while (waiting.size) {
    const [at] = waiting;
    waiting.delete(at);
    const scene = sceneAt(it, pairs[at], facts[at]);
    const gates = createGates();
    const wiring = createWiring(gates, terms);
    const asker = createAsker(gates, CONFLICTS, it.toProve);
    for (const term of scene.given) gates.require(wiring.literalOf(term));
    const goals = [...goalsOf(it, scene, facts)].filter(({ holds }) => terms.numberIn(holds) !== 1n);
    const dropped = new Set<Goal>();
    const drop = (goal: Goal) => {
      dropped.add(goal);
      const { at: there, fact } = goal.fact!;
      facts[there] = facts[there].filter((each) => each !== fact);
      waiting.add(there);
    };
    for (const goal of goals) {
      // Of two ends that may differ nothing is said yet: that could be put right by nobody, as facts only become fewer.
      if (dropped.has(goal)) continue;
      const wire = wiring.literalOf(goal.holds);
      let verdict = it.prover.isProven(scene.given, goal.holds) ? 'impossible' : it.prover.isHard(scene.given, goal.holds) ? 'unknown' : asker.ask([wire ^ 1]);
      if (verdict === 'unknown') it.prover.giveUp(scene.given, goal.holds);
      if (verdict === 'unknown' && (isPatient || !goal.fact) && it.prover.prove(scene.given, goal.holds) !== null) verdict = 'impossible';
      if (verdict === 'impossible') {
        gates.require(wire);
        continue;
      }
      if (!goal.fact) return isHasty && 'hasty';
      if (verdict === 'unknown') {
        isHasty = !isPatient;
        drop(goal);
        continue;
      }
      // One way to fail often shows several at once.
      const read = terms.createReading((variable) => wiring.numberFrom(variable, asker.holds));
      for (const each of goals) if (each.fact && !dropped.has(each) && !read(each.holds)) drop(each);
    }
  }
  return true;
}

/** Whether at moments that there were all of this is so. Where nobody ever was nothing may be given. */
function isReal({ terms, inputs }: Case, { given, states }: Scene, goals: readonly Goal[], moments: readonly Moment[]): boolean {
  if (!moments.length) return !given.length;
  return moments.every((moment) => {
    const values = new Map(inputs.map((input, i) => [input, moment.inputs[i]]));
    states.forEach((state, side) => state.forEach((term, id) => values.set(term, moment.values[side][id])));
    const read = terms.createReading((variable) => values.get(variable)!);
    return given.every((term) => read(term)) && goals.every(({ holds }) => read(holds));
  });
}

/** Asks once more for everything, each from nothing and with a proof. */
function certify(it: Inquired, facts: Fact[][], moments: readonly Moment[][]): { asked: number; steps: number } | null {
  const { terms, pairs } = it;
  let [asked, steps] = [0, 0];
  for (const [at, pair] of pairs.entries()) {
    const scene = sceneAt(it, pair, facts[at]);
    const goals = [...goalsOf(it, scene, facts)];
    if (at && !isReal(it, scene, goals, moments[at])) return null;
    const open = goals.map(({ holds }) => holds).filter((holds) => terms.numberIn(holds) !== 1n && !it.prover.isProven(scene.given, holds));
    if (!open.length) continue;
    // All of it together is one question, and has to be built only once.
    const together = ask(terms, scene.given, open.reduce((a, b) => terms.apply('and', 1, [a, b]), terms.number(1n, 1)), CONFLICTS, it.toProve);
    if (together !== null) {
      asked += 1;
      steps += together;
      for (const holds of open) it.prover.note(scene.given, holds);
      continue;
    }
    for (const holds of open) {
      const more = it.prover.prove(scene.given, holds);
      if (more === null) return null;
      asked += 1;
      steps += more;
    }
  }
  return { asked, steps };
}

/** Whether the second program is the same as the first. `stands` names blocks of the second at which it is where the first is at a head. */
export function compare(one: Graph, other: Graph, stands?: ReadonlyMap<number, number>): Sameness {
  const cut = createCase([one, other], stands);
  const it: Inquired = { ...cut, prover: createProver(cut.terms, cut.toProve) };
  const watched = watch(it.given, it.pairs);
  const apart = (found: Difference | null): Sameness => (found ? { kind: 'different', ...simplest(it.given, found) } : { kind: 'open' });
  if (!watched) return apart(partOf(it));
  if ('difference' in watched) return apart(watched.difference);
  const nothing = it.pairs.map(() => []);
  const named = namedIn(it, it.pairs.flatMap((pair) => [...goalsOf(it, sceneAt(it, pair, []), nothing)].map(({ holds }) => holds)));
  if (named) return apart(named);
  watched.facts[0] = [];
  let facts = [...watched.facts];
  let isSettled = settle(it, facts, false);
  if (isSettled === 'hasty') {
    facts = [...watched.facts];
    isSettled = settle(it, facts, true);
  }
  const proof = isSettled === true ? certify(it, facts, watched.moments) : null;
  if (!proof) return apart(partOf(it));
  return { kind: 'same', ...proof, facts: it.pairs.map((pair, at) => ({ pair, facts: facts[at].filter((fact) => tells(it.graphs, fact)) })).slice(1) };
}

/** Whether a fact is about a variable of a loop, and not just another way to work something out. */
const tells = (graphs: readonly Graph[], { one, other }: Fact) => [one, other].some((ref) => 'id' in ref && nodeAt(graphs[(ref as Ref).side], (ref as Ref).id).op === 'merge');
