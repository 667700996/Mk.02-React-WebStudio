/**
 * The search is believed in nothing. A yes is put into the question, a no has to come with a proof that two other programs accept, and on
 * small questions both are held against a list of all cases.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { factorsOf } from '../../src/decide/questions.ts';
import { checkProof } from '../../src/decide/sat/check.ts';
import { literal, not, parseDimacs, printDimacs, satisfies, type Formula, type Literal } from '../../src/decide/sat/formula.ts';
import { createProof, printProof, stepsOf } from '../../src/decide/sat/proof.ts';
import { recheck } from '../../src/decide/sat/recheck.ts';
import { createSolver } from '../../src/decide/sat/solver.ts';
import { forAll, gen, mulberry32, type Gen } from '../support/property.ts';

/** Clauses of one to four literals, around the density at which yes turns into no. */
const formulas = (most: number): Gen<Formula> => (r) => {
  const variables = gen.int(1, most)(r);
  const clauses = gen.array(gen.array(gen.int(0, 2 * variables - 1), 2, 4), variables, Math.ceil(variables * 4.5))(r);
  return { variables, clauses: r() < 0.3 ? [...clauses, [gen.int(0, 2 * variables - 1)(r)]] : clauses };
};

const cases = function* (variables: number) {
  for (let bits = 0; bits < 1 << variables; bits++) yield Array.from({ length: variables }, (_, v) => (bits >> v) & 1);
};
const bySearchingAll = (formula: Formula) => [...cases(formula.variables)].some((model) => satisfies(formula, model));

function ask(formula: Formula, assumptions: Literal[] = [], portion = Infinity) {
  const proof = createProof();
  const solver = createSolver({ proof });
  solver.reserve(formula.variables);
  for (const clause of formula.clauses) solver.add(clause);
  let verdict = solver.solve(assumptions, portion);
  while (verdict === 'unknown') verdict = solver.solve(assumptions, portion);
  return { verdict, solver, proof };
}

/** Three literals on three different variables for each clause. */
function randomThree(variables: number, count: number, seed: number): Formula {
  const random = mulberry32(seed);
  const clauses = Array.from({ length: count }, () => {
    const chosen = new Set<number>();
    while (chosen.size < 3) chosen.add(Math.floor(random() * variables));
    return [...chosen].map((v) => literal(v, random() < 0.5));
  });
  return { variables, clauses };
}

/** One pigeon more than there are holes. */
function pigeons(holes: number): Formula {
  const sits = (pigeon: number, hole: number) => literal(pigeon * holes + hole);
  const all = Array.from({ length: holes + 1 }, (_, pigeon) => pigeon);
  const each = Array.from({ length: holes }, (_, hole) => hole);
  return {
    variables: holes * (holes + 1),
    clauses: [
      ...all.map((pigeon) => each.map((hole) => sits(pigeon, hole))),
      ...each.flatMap((hole) => all.flatMap((a) => all.slice(a + 1).map((b) => [not(sits(a, hole)), not(sits(b, hole))]))),
    ],
  };
}

test('says of every small question what going through all cases says, and proves each no', () => {
  const met = { possible: 0, impossible: 0 };
  forAll(formulas(10), (formula) => {
    const { verdict, solver, proof } = ask(formula);
    assert.equal(verdict, bySearchingAll(formula) ? 'possible' : 'impossible');
    met[verdict as keyof typeof met] += 1;
    if (verdict === 'possible') return assert.ok(satisfies(formula, solver.model()!));
    const checked = checkProof(formula, proof.words());
    assert.ok(checked.sound);
    assert.ok(recheck(checked.reasoned));
    // The clauses that the proof rests on are enough for a no.
    assert.ok(!bySearchingAll({ ...formula, clauses: checked.needed.map((id) => formula.clauses[id]) }));
  }, { runs: 600 });
  assert.ok(met.possible > 100 && met.impossible > 100, JSON.stringify(met));
});

test('counts how often the proof names each clause, and tells how far it has come', () => {
  const formula = pigeons(5);
  const { proof } = ask(formula);
  const heard: number[] = [];
  const checked = checkProof(formula, proof.words(), [], (step) => heard.push(step));
  assert.ok(checked.sound);
  const named = new Int32Array(formula.clauses.length);
  for (const { because } of checked.reasoned.steps) for (const id of because) if (id < named.length) named[id] += 1;
  assert.deepEqual(checked.uses, named);
  assert.deepEqual(checked.needed, [...named.keys()].filter((id) => named[id] > 0));
  assert.ok(heard.every((step, i) => step === 256 * (i + 1)) && heard.length === Math.floor(checked.steps / 256), String(heard));
});

test('a proof is printed as the checkers of the competition read it', () => {
  const proof = createProof();
  proof.add([0, 3]);
  proof.remove([5]);
  proof.add([]);
  assert.equal(printProof(proof.words()), '1 -2 0\nd -3 0\n0\n');
});

/**
 * Reads a printed proof as strictly as can be: what was dropped is gone, and each new clause has to break by following alone. It is done
 * at the empty clause, or after so many steps since the first clause was dropped.
 */
function strictly(question: string, proof: string, enough = Infinity): boolean {
  type Entry = { clause: readonly Literal[]; times: number };
  const kept = new Map<string, Entry>();
  /** By literal, the clauses it stands in, and by nothing those of one literal, which begin every chain. */
  const having = new Map<Literal | null, Set<Entry>>();
  const list = (entry: Entry, present: boolean) => {
    for (const l of [...entry.clause, ...(entry.clause.length === 1 ? [null] : [])]) {
      if (!having.has(l)) having.set(l, new Set());
      if (present) having.get(l)!.add(entry);
      else having.get(l)!.delete(entry);
    }
  };
  const keep = (clause: readonly Literal[], by: number): boolean => {
    const key = [...clause].sort((a, b) => a - b).join();
    const entry = kept.get(key) ?? { clause, times: 0 };
    entry.times += by;
    kept.set(key, entry);
    list(entry, entry.times > 0);
    return entry.times >= 0;
  };
  /** Whether following alone breaks a clause once this one is taken to be false. */
  const follows = (clause: readonly Literal[]) => {
    // A set hands out what is added to it while it is being gone through.
    const wrong = new Set<Literal | null>([null, ...clause]);
    for (const gone of wrong) {
      for (const { clause: other } of having.get(gone) ?? []) {
        const first = other.findIndex((l) => !wrong.has(l));
        if (first < 0) return true;
        if (other.findLastIndex((l) => !wrong.has(l)) === first) wrong.add(other[first] ^ 1);
      }
    }
    return false;
  };
  for (const clause of parseDimacs(question).clauses) keep([...new Set(clause)], 1);
  let dropped = false;
  for (const line of proof.trimEnd().split('\n')) {
    const clause = parseDimacs(line.replace('d ', '')).clauses[0] ?? [];
    if (line.startsWith('d')) {
      dropped = true;
      if (!keep(clause, -1)) return false;
      continue;
    }
    // Before anything is dropped nothing can be missing, and the other checkers see to that part.
    if (dropped && !follows(clause)) return false;
    keep(clause, 1);
    if (clause.length === 0 || (dropped && --enough === 0)) return true;
  }
  return false;
}

test('the files hold for a checker that forgets every clause it is told to forget', () => {
  // Its search settles some variables for good and then drops the clauses that settled them.
  const { formula } = factorsOf(2097143n);
  const { verdict, proof, solver } = ask(formula);
  assert.equal(verdict, 'impossible');
  assert.ok(solver.stats.forgotten > 500);
  const [question, printed] = [printDimacs(formula), printProof(proof.words())];
  assert.ok(strictly(question, printed, 60));
  assert.ok(!strictly('p cnf 2 2\n1 2 0\n-1 2 0\n', '2 0\nd 1 2 0\n0\n'), 'without the last clause there is nothing left to contradict');
  assert.ok(strictly('p cnf 2 3\n1 2 0\n-1 2 0\n-2 0\n', '2 0\nd 1 2 0\n0\n'));
});

test('pausing after every contradiction changes nothing', () => {
  forAll(gen.int(1, 1e9), (seed) => {
    const formula = randomThree(60, 256, seed);
    const [whole, slices] = [ask(formula), ask(formula, [], 1)];
    assert.equal(slices.verdict, whole.verdict);
    assert.deepEqual(slices.solver.stats, whole.solver.stats);
    assert.deepEqual(slices.solver.model(), whole.solver.model());
  }, { runs: 25 });
});

test('under assumptions it names those that cannot stand together, and proves it', () => {
  let blamed = 0;
  forAll(gen.record({ formula: formulas(9), wanted: gen.array(gen.int(0, 17), 0, 5) }), ({ formula, wanted }) => {
    const assumptions = wanted.filter((l) => l < 2 * formula.variables);
    const { verdict, solver, proof } = ask(formula, assumptions);
    const under = (literals: readonly Literal[]) => ({ ...formula, clauses: [...formula.clauses, ...literals.map((l) => [l])] });
    assert.equal(verdict, bySearchingAll(under(assumptions)) ? 'possible' : 'impossible');
    if (verdict === 'possible') return assert.ok(satisfies(under(assumptions), solver.model()!));
    const failed = solver.failed();
    assert.ok(failed.every((l) => assumptions.includes(l)));
    assert.ok(!bySearchingAll(under(failed)));
    const goal = failed.map(not);
    const checked = checkProof(formula, proof.words(), goal);
    assert.ok(checked.sound && recheck(checked.reasoned, goal));
    if (failed.length) blamed += 1;
    // The same search answers the next question on the same clauses.
    assert.equal(solver.solve(), bySearchingAll(formula) ? 'possible' : 'impossible');
  }, { runs: 500 });
  assert.ok(blamed > 40, String(blamed));
});

test('one search answers a row of questions under changing assumptions, and none of them harms the next', () => {
  const wanted = gen.array(gen.array(gen.int(0, 15), 0, 5), 2, 7);
  forAll(gen.record({ seed: gen.int(0, 1e6), wanted }), ({ seed, wanted: rows }) => {
    const formula = randomThree(8, 24, seed);
    const solver = createSolver();
    for (const clause of formula.clauses) solver.add(clause);
    solver.reserve(formula.variables);
    for (const assumptions of rows) {
      const under = (literals: readonly Literal[]) => ({ ...formula, clauses: [...formula.clauses, ...literals.map((l) => [l])] });
      const verdict = solver.solve(assumptions);
      assert.equal(verdict, bySearchingAll(under(assumptions)) ? 'possible' : 'impossible');
      if (verdict === 'impossible') assert.ok(!bySearchingAll(under(solver.failed())));
    }
  }, { runs: 300 });
});

test('clauses may come in between questions', () => {
  forAll(formulas(9), (formula) => {
    const solver = createSolver();
    formula.clauses.forEach((clause, i) => {
      solver.add(clause);
      const sofar = { variables: formula.variables, clauses: formula.clauses.slice(0, i + 1) };
      if (i % 5 === 0) assert.equal(solver.solve(), bySearchingAll(sofar) ? 'possible' : 'impossible');
    });
  }, { runs: 80 });
});

test('settles questions that are far too large for a list of cases', () => {
  for (const [formula, verdict] of [[pigeons(7), 'impossible'], [randomThree(150, 700, 11), 'impossible'], [randomThree(3000, 9300, 5), 'possible']] as const) {
    const found = ask(formula);
    assert.equal(found.verdict, verdict);
    if (verdict === 'possible') assert.ok(satisfies(formula, found.solver.model()!));
    else {
      const checked = checkProof(formula, found.proof.words());
      assert.ok(checked.sound && recheck(checked.reasoned));
      assert.ok(found.solver.stats.forgotten > 0 || found.solver.stats.conflicts < 2000);
    }
  }
});

test('a proof with one step falsified is refused', () => {
  const formula = pigeons(5);
  const words = ask(formula).proof.words();
  const steps = [...stepsOf(words)].filter(({ removed, literals }) => !removed && literals.length > 0);
  let refused = 0;
  // Turning a literal around may by chance leave a clause that follows as well, but hardly ever does.
  const tried = steps.slice(0, 60);
  for (const { literals } of tried) {
    literals[0] ^= 1;
    const checked = checkProof(formula, words);
    if (!checked.sound) refused += 1;
    else assert.ok(recheck(checked.reasoned)); // Whatever is let through must still be right.
    literals[0] ^= 1;
  }
  assert.ok(refused > tried.length * 0.8, `${refused} of ${tried.length}`);
  assert.deepEqual(checkProof({ ...formula, clauses: formula.clauses.slice(1) }, words).sound, false);
  assert.equal(checkProof(formula, new Int32Array(0)).sound, false);
  // Just saying that it is impossible is not a proof.
  const claim = createProof();
  claim.add([]);
  assert.equal(checkProof({ variables: 2, clauses: [[0, 2]] }, claim.words()).sound, false);
  assert.equal(checkProof(formula, claim.words()).sound, false);
});

test('the smallest checker takes nothing on trust', () => {
  const { sound, ...rest } = checkProof(pigeons(4), ask(pigeons(4)).proof.words());
  assert.ok(sound && 'reasoned' in rest);
  const { reasoned } = rest;
  assert.ok(recheck(reasoned));
  reasoned.steps.forEach((step, i) => {
    const without = (because: number[]) => ({ ...reasoned, steps: reasoned.steps.with(i, { ...step, because }) });
    assert.ok(!recheck(without(step.because.slice(0, -1))), 'the clause that ends in a contradiction is missing');
    assert.ok(!recheck(without([...step.because, 1e6])), 'a reason that nobody knows');
  });
  assert.ok(!recheck({ ...reasoned, steps: reasoned.steps.slice(0, -1) }));
  assert.ok(!recheck({ ...reasoned, steps: [] }));
});

test('the format of the solvers goes there and back, and says what it does not understand', () => {
  forAll(formulas(12), (formula) => assert.deepEqual(parseDimacs(printDimacs(formula, ['made up'])), formula));
  assert.deepEqual(parseDimacs('1 -2\n3 0 -1 0'), { variables: 3, clauses: [[0, 3, 4], [1]] });
  assert.equal(parseDimacs('p cnf 7 1\n1 0').variables, 7);
  assert.throws(() => parseDimacs('p cnf 2 1\n1 x 0'), /^FormulaError|Line 2: “x” is not a whole number/);
  assert.throws(() => parseDimacs('p dnf 2 1'), /Line 1: the header/);
  assert.throws(() => parseDimacs('c two\np cnf 2 1\np cnf 2 1'), /Line 3: there is a header already/);
  assert.throws(() => parseDimacs('123456789012 0'), /Line 1: variable 123456789012 is too large/);
});
