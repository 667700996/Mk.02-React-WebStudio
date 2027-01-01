/** How the search is shown: slowly at first, never keeping the page waiting, and beside a search that learns nothing. */

import assert from 'node:assert/strict';
import test from 'node:test';
import { BEGINNING, change, type Hearing } from '../../src/components/decide/hearingState.ts';
import { reasonOf, verdictOf } from '../../src/components/decide/verdict.ts';
import { createPacer } from '../../src/decide/pace.ts';
import { createPlainSearch } from '../../src/decide/plain.ts';
import { satisfies, type Formula } from '../../src/decide/sat/formula.ts';
import { forAll, gen } from '../support/property.ts';

test('one contradiction at a time to begin with, then more and more', () => {
  const pacer = createPacer();
  const portions: number[] = [];
  const waits: number[] = [];
  for (let i = 0; i < 60; i++) {
    portions.push(pacer.portion());
    waits.push(pacer.took(0.01, 'rising'));
  }
  assert.deepEqual(portions.slice(0, 3), [1, 1, 1]);
  assert.ok(portions.every((portion, i) => i === 0 || portion >= portions[i - 1]) && portions[59] > 1000);
  assert.ok(waits[0] > 500 && waits.every((wait, i) => i === 0 || wait <= waits[i - 1]) && waits[59] === 40);
});

test('on any machine a portion comes to take about as long as a word from the page may wait', () => {
  forAll(gen.logFloat(0.001, 30), (each) => {
    const pacer = createPacer();
    let spent = 0;
    for (let i = 0; i < 200; i++) pacer.took((spent = pacer.portion() * each), 'full');
    // Halved whenever it takes too long, doubled when it does not.
    assert.ok(spent <= Math.max(120, each) && (spent >= 29 || each > 29), `${spent} ms at ${each} ms each`);
    assert.equal(pacer.took(1, 'full'), 0);
  });
});

test('the plain search finds what going through all cases finds, in whatever portions', () => {
  const met = new Set<string>();
  forAll(gen.record({ clauses: gen.array(gen.array(gen.int(0, 15), 0, 4), 0, 44), portion: gen.int(1, 50) }), ({ clauses, portion }) => {
    const formula: Formula = { variables: 8, clauses };
    const can = Array.from({ length: 256 }, (_, bits) => Array.from({ length: 8 }, (_, v) => (bits >> v) & 1)).some((model) => satisfies(formula, model));
    const go = createPlainSearch(formula);
    let state = go(portion);
    let told = 0;
    while (state.verdict === 'unknown') {
      assert.ok(state.contradictions - told === portion);
      told = state.contradictions;
      state = go(portion);
    }
    assert.equal(state.verdict, can ? 'possible' : 'impossible');
    assert.deepEqual(go(portion), state);
    met.add(state.verdict);
  });
  assert.equal(met.size, 2);
});

test('the page says what it has heard, and starts afresh with each question', () => {
  const turn = 1;
  const counts = { conflicts: 3, decisions: 5, propagations: 8, learned: 2 };
  const glimpse = { trail: new Int32Array(), fresh: 0, lesson: new Int32Array(), heat: new Float32Array() };
  const proof = { verdict: 'impossible', proven: true, uses: new Int32Array(2), needed: 1, steps: 3, carrying: 2 } as const;
  const sayings: [Hearing, string, RegExp][] = [];
  let now = change(BEGINNING, { kind: 'begin', pace: 'full' });
  sayings.push([now, 'Thinking.', /assumes something/]);
  now = change(now, { turn, kind: 'thought', glimpse, counts, spent: 12 });
  assert.deepEqual([now.counts, now.spent, now.pace], [counts, 12, 'full']);
  sayings.push([change(now, { turn, kind: 'gaveUp' }), 'Not settled.', /After 3 contradictions/]);
  now = change(now, { turn, kind: 'checking', share: 0.256 });
  sayings.push([now, 'Checking the proof.', /26%/]);
  sayings.push([change(now, { turn, kind: 'conclusion', conclusion: proof, leaning: new Float32Array(), checking: 9 }), 'No. Impossible.', /two other programs/]);
  sayings.push([change(now, { turn, kind: 'conclusion', conclusion: { ...proof, proven: false }, leaning: new Float32Array(), checking: 9 }), 'The proof does not hold.', /mistake of this page/]);
  sayings.push([change(now, { turn, kind: 'refused', message: 'Line 1: what is this' }), 'No answer.', /^Line 1: what is this\.$/]);
  for (const [hearing, verdict, reason] of sayings) {
    assert.equal(verdictOf(hearing), verdict);
    assert.match(reasonOf(hearing), reason);
  }
  assert.deepEqual(change(now, { kind: 'begin', pace: 'rising' }), BEGINNING);
});
