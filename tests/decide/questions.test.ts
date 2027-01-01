/**
 * Questions in clauses. That the clauses say what the sentence says is shown by the known answers: where a colouring stops being possible
 * has been published for a century, and factors can be multiplied.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { BOUNDS, casesOf, isHard, printAsk, questionFor, readAsk, type Ask } from '../../src/decide/asks.ts';
import { createFollower } from '../../src/decide/follow.ts';
import { CHOSEN, createHearing, FOLLOWED, LEARNED, RETURNED } from '../../src/decide/hearing.ts';
import type { Answer } from '../../src/decide/questions.ts';
import { dominoes, evenlySpaced, factorsOf, party, pythagoras, sameSum, schur, type Question } from '../../src/decide/questions.ts';
import type { Literal } from '../../src/decide/sat/formula.ts';
import { createGates, NO, YES } from '../../src/decide/sat/gates.ts';
import { createSolver } from '../../src/decide/sat/solver.ts';
import { add, constantWord, less, multiply, readWord } from '../../src/decide/sat/words.ts';
import { forAll, gen } from '../support/property.ts';

/** Whether it can be, with every yes and no confirmed on the way. */
function possible(question: Question): boolean {
  const hearing = createHearing(question);
  while (hearing.advance(5000).verdict === 'unknown');
  const conclusion = hearing.conclude();
  assert.ok(conclusion.verdict === 'possible' ? conclusion.holds : conclusion.proven);
  return conclusion.verdict === 'possible';
}

test('colourings stop being possible where mathematics says they do', () => {
  // Schur 1916, van der Waerden 1927, Greenwood and Gleason 1955.
  assert.deepEqual([4, 5].map((n) => possible(schur(n, 2))), [true, false]);
  assert.deepEqual([13, 14].map((n) => possible(schur(n, 3))), [true, false]);
  assert.deepEqual([8, 9].map((n) => possible(evenlySpaced(n, 3))), [true, false]);
  assert.deepEqual([34, 35].map((n) => possible(evenlySpaced(n, 4))), [true, false]);
  assert.deepEqual([26, 27].map((n) => possible(evenlySpaced(n, 3, 3))), [true, false]);
  assert.deepEqual([5, 6].map((n) => possible(party(n, 3, 3))), [true, false]);
  assert.equal(possible(party(8, 3, 4)), true);
  assert.equal(possible(party(17, 4, 4)), true);
  assert.equal(possible(pythagoras(1500)), true);
});

test('a multiplier run backwards finds the factors, and none for a prime', () => {
  const isPrime = (n: number) => n > 1 && Array.from({ length: Math.floor(Math.sqrt(n)) - 1 }, (_, i) => i + 2).every((d) => n % d !== 0);
  forAll(gen.int(4, 4000), (n) => assert.equal(possible(factorsOf(BigInt(n))), !isPrime(n)), { runs: 40 });
  assert.equal(possible(factorsOf(1009n * 1013n)), true);
  assert.equal(possible(factorsOf(65521n)), false);
});

test('a board without two opposite corners cannot be covered, one without two corners of an edge can', () => {
  assert.equal(possible(dominoes(6, [0, 35])), false);
  assert.equal(possible(dominoes(6, [0, 5])), true);
  assert.equal(possible(dominoes(3, [])), false);
});

test('whichever way three numbers are added, the circuits agree', () => {
  for (const width of [1, 5, 9]) assert.equal(possible(sameSum(width)), false);
});

/** What is wrong with an answer that says otherwise in one place. */
function* spoilt(answer: Answer): Generator<Answer> {
  if (answer.kind === 'factors') yield { ...answer, factors: [answer.factors[0], answer.factors[1] + 1n] };
  if (answer.kind === 'colours') yield { ...answer, colours: answer.colours.map(() => 0) };
  if (answer.kind === 'colours') yield { ...answer, colours: answer.colours.slice(1) };
  if (answer.kind === 'pairs') for (const side of [0, 1]) yield { ...answer, colours: answer.colours.map(() => side) };
  if (answer.kind === 'tiles') for (const tile of [-1, 0]) yield { ...answer, tiles: answer.tiles.with(1, tile) };
  if (answer.kind === 'values') yield { ...answer, values: answer.values.map((value) => !value) };
  yield { kind: 'sums', inputs: [], sums: [1n, 1n] };
}

test('an answer is judged by the sentence, so a wrong one is refused', () => {
  const questions = [factorsOf(91n), schur(13, 3), schur(4, 2), party(8, 3, 4), dominoes(4, []), questionFor({ kind: 'text', text: '1 2 0 -1 -2 0 1 0' })];
  for (const question of questions) {
    const hearing = createHearing(question);
    while (hearing.advance(5000).verdict === 'unknown');
    const conclusion = hearing.conclude();
    assert.ok(conclusion.verdict === 'possible' && conclusion.holds);
    for (const wrong of spoilt(conclusion.answer)) assert.equal(question.holds(wrong), false, JSON.stringify(wrong, (_, value) => (typeof value === 'bigint' ? String(value) : value)));
  }
  // No sum can be told that these circuits would really give, since they agree on every one.
  for (const sums of [[6n, 7n], [7n, 6n], [6n, 6n]] as const) assert.equal(sameSum(4).holds({ kind: 'sums', inputs: [1n, 2n, 3n], sums: [...sums] }), false);
});

test('every question is about what it says it is about', () => {
  // There are 52 right triangles with whole sides up to 100, and one more clause names the first colour.
  assert.equal(pythagoras(100).formula.clauses.length, 2 * 52 + 1);
  assert.deepEqual([0, 5].map(party(4, 3, 3).name), ['Guests 1 and 2', 'Guests 3 and 4']);
  assert.deepEqual([schur(9, 3).name(7), schur(9, 2).name(7)], ['Number 3 in colour 2', 'Number 8']);
  assert.deepEqual([0, 1].map(dominoes(3, []).name), ['A tile on squares 1 and 2', 'A tile on squares 1 and 4']);
  assert.deepEqual([0, 1, 5].map(factorsOf(15n).name), ['What is always true', 'Bit 0 of the smaller factor', 'Bit 2 of the larger factor']);
  assert.equal(possible(questionFor({ kind: 'dominoes', side: 4, apart: true })), false);
  assert.equal(possible(questionFor({ kind: 'dominoes', side: 4, apart: false })), true);
});

test('the wires of a processor add, multiply and compare', () => {
  forAll(gen.record({ a: gen.int(0, 255), b: gen.int(0, 63) }), ({ a, b }) => {
    // Once with the numbers built in, where the gates have to fold away to constants, and once as unknowns.
    for (const free of [false, true]) {
      const gates = createGates();
      const word = (value: number, width: number) => {
        const constant = constantWord(value, width);
        if (!free) return constant;
        const wires = constant.map(() => gates.wire());
        wires.forEach((wire, i) => gates.require(gates.xor(wire, gates.xor(constant[i], YES))));
        return wires;
      };
      const [x, y] = [word(a, 8), word(b, 6)];
      const found = { sum: add(gates, x, y), product: multiply(gates, x, y), smaller: [less(gates, x, y)] };
      const { variables, clauses } = gates.formula();
      const solver = createSolver();
      solver.reserve(variables);
      for (const clause of clauses) solver.add(clause);
      assert.equal(solver.solve(), 'possible');
      const read = (part: readonly Literal[]) => Number(readWord(part, solver.model()!));
      assert.deepEqual([read(found.sum), read(found.product), read(found.smaller)], [a + b, a * b, Number(a < b)]);
      if (!free) assert.ok(found.product.every((l) => l === YES || l === NO));
    }
  }, { runs: 60 });
});

test('the record of a search can be followed from outside', () => {
  const question = schur(14, 3);
  const hearing = createHearing(question);
  const follow = createFollower(question.formula.variables);
  const trail: Literal[] = [];
  const starts: number[] = [];
  let [contradictions, verdict, chosen, followed] = [0, 'unknown', 0, 0];
  while (verdict === 'unknown') {
    const progress = hearing.advance(7);
    verdict = progress.verdict;
    const before = contradictions;
    let clash: Literal[] = [];
    for (let i = 0; i < progress.record.length; i++) {
      const [value, kind] = [progress.record[i] >> 2, progress.record[i] & 3];
      if (kind === LEARNED) {
        const clause = progress.record.subarray(i + 1, i + 1 + value);
        assert.ok(clause.every((l) => trail.includes(l ^ 1)), 'a lesson is about what was just assumed');
        contradictions += 1;
        clash = trail.map((l, at) => 2 * l + (starts.includes(at) ? 1 : 0));
        i += value;
      } else if (kind === RETURNED) trail.length = starts.splice(value)[0];
      else {
        if (kind === CHOSEN) chosen += starts.push(trail.length) && 1;
        else {
          assert.equal(kind, FOLLOWED);
          followed += 1;
        }
        assert.ok(!trail.includes(value) && !trail.includes(value ^ 1));
        trail.push(value);
      }
    }
    assert.equal(contradictions, progress.counts.learned);
    assert.deepEqual([chosen, followed], [progress.counts.decisions, progress.counts.propagations]);
    // What is kept for the eye is the chain at the last contradiction, and how much each variable took part.
    const seen = follow(progress.record);
    if (contradictions > before) {
      assert.deepEqual([...seen.trail], clash);
      assert.ok(seen.fresh <= clash.length);
      assert.ok(seen.lesson.every((l) => seen.heat[l >> 1] >= 1 && clash.some((entry) => entry >> 1 === (l ^ 1))));
      assert.ok(seen.heat.every((times) => times <= contradictions - before));
    }
  }
  assert.equal(verdict, 'impossible');
});

test('one step of the search is one contradiction', () => {
  const hearing = createHearing(party(9, 3, 4));
  for (let told = 1; told <= 200; told++) assert.equal(hearing.advance(1).counts.conflicts, told);
});

test('what contradicts itself as it stands is proven in one step', () => {
  for (const text of ['1 0 -1 0', '1 2 0 0', '1 0 -1 2 0 -2 0']) {
    const hearing = createHearing(questionFor({ kind: 'text', text }));
    assert.equal(hearing.advance(1).verdict, 'impossible');
    const conclusion = hearing.conclude();
    assert.ok(conclusion.verdict === 'impossible' && conclusion.proven && conclusion.steps >= 1 && conclusion.carrying <= conclusion.steps, text);
  }
  assert.throws(() => questionFor({ kind: 'text', text: 'c nothing here\n' }), /no clause/);
});

test('the number of cases is that of the free choices', () => {
  assert.deepEqual(casesOf({ kind: 'sum', width: 16 }), [2, 48]);
  assert.deepEqual(casesOf({ kind: 'schur', n: 44, colours: 4 }), [4, 44]);
  assert.deepEqual(casesOf({ kind: 'factors', n: 101 }), [9, 1]); // From 2 to 10.
  for (const side of [2, 5, 8]) for (const apart of [true, false]) {
    // One variable for each place of a tile, and nothing else.
    assert.equal(casesOf({ kind: 'dominoes', side, apart })[1], questionFor({ kind: 'dominoes', side, apart }).formula.variables);
  }
  const guests = { kind: 'party', people: 9, friends: 3, strangers: 4 } as const;
  assert.equal(casesOf(guests)[1], questionFor(guests).formula.variables);
});

test('the page warns of what may never end, and only of that', () => {
  assert.ok(isHard({ kind: 'party', people: 18, friends: 4, strangers: 4 }) && isHard({ kind: 'party', people: 14, friends: 5, strangers: 3 }));
  assert.ok(isHard({ kind: 'schur', n: 45, colours: 4 }) && isHard({ kind: 'spaced', n: 178, length: 5 }) && isHard({ kind: 'factors', n: BOUNDS.factors.n[1] }));
  const easy: Ask[] = [{ kind: 'party', people: 17, friends: 4, strangers: 4 }, { kind: 'schur', n: 44, colours: 4 }, { kind: 'schur', n: 60, colours: 3 }, { kind: 'sum', width: 16 }];
  assert.deepEqual(easy.filter(isHard), []);
});

test('a question survives its way through an address', () => {
  const asks: Ask[] = [
    { kind: 'factors', n: 1048573 }, { kind: 'party', people: 17, friends: 4, strangers: 4 }, { kind: 'dominoes', side: 8, apart: false },
    { kind: 'schur', n: 44, colours: 4 }, { kind: 'text', text: 'p cnf 2 2\n1 2 0\n-1 -2 0\n' },
  ];
  for (const ask of asks) assert.deepEqual(readAsk(printAsk(ask)), ask);
  for (const bad of ['', 'kind=factors', 'kind=factors&n=3', 'kind=party&people=99&friends=3&strangers=3', 'kind=toString', 'kind=schur&n=4.5&colours=2']) assert.equal(readAsk(bad), null);
  assert.equal(possible(questionFor(asks[4])), true);
});
