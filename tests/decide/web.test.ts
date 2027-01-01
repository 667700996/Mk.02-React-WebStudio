/** The picture of a question: which variables are tied together, and which ties a proof needs. */

import assert from 'node:assert/strict';
import test from 'node:test';
import type { Formula } from '../../src/decide/sat/formula.ts';
import { leaningOn, webOf } from '../../src/decide/web.ts';
import { forAll, gen } from '../support/property.ts';

test('two dots are linked exactly if some clause ties their variables', () => {
  const clauses = gen.array(gen.array(gen.int(0, 39), 1, 6), 0, 40);
  forAll(gen.record({ clauses, chosen: gen.array(gen.int(0, 39), 0, 8) }), ({ clauses, chosen }) => {
    const formula: Formula = { variables: 20, clauses };
    const web = webOf(formula);
    const tied = (some: readonly (readonly number[])[]) => {
      const keys = new Set<string>();
      for (const clause of some) {
        const members = [...new Set(clause.map((l) => l >> 1))];
        members.forEach((a, i) => {
          const b = members[(i + 1) % members.length];
          if (a !== b) keys.add([a, b].sort((p, q) => p - q).join());
        });
      }
      return [...keys].sort();
    };
    const keyOf = (link: number) => [web.variables[web.pairs[2 * link]], web.variables[web.pairs[2 * link + 1]]].sort((p, q) => p - q).join();
    const all = Array.from({ length: web.pairs.length / 2 }, (_, link) => link);
    assert.deepEqual(all.map(keyOf).sort(), tied(clauses));
    assert.deepEqual([...web.variables].sort((a, b) => a - b), [...new Set(clauses.flat().map((l) => l >> 1))].sort((a, b) => a - b));
    const needed = chosen.filter((c) => c < clauses.length);
    const uses = clauses.map((_, c) => needed.filter((other) => other === c).length);
    const leaning = leaningOn(web, uses);
    assert.ok(leaning.every((lean) => lean >= 0 && lean <= 1) && (tied(needed.map((c) => clauses[c])).length === 0 || Math.max(...leaning) === 1));
    assert.deepEqual(all.filter((link) => leaning[link]).map(keyOf).sort(), tied(needed.map((c) => clauses[c])));
  });
});

test('the more steps name a clause, the brighter are its links', () => {
  const web = webOf({ variables: 4, clauses: [[0, 2], [2, 4], [4, 6], [0, 2]] });
  const [first, second, third] = leaningOn(web, [2, 1, 0, 9]);
  assert.deepEqual([first, second, third], [1, 0.5, 0]);
  assert.deepEqual([...leaningOn(web, [])], [0, 0, 0]);
});
