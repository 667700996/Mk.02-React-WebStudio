/** Where the clauses live. A search on its way forgets half of them again and again, and must find the rest. */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createArena } from '../../src/decide/sat/arena.ts';
import { forAll, gen } from '../support/property.ts';

test('what is not forgotten keeps everything it had when the arena is packed', () => {
  const step = gen.record({ clause: gen.array(gen.int(0, 99), 2, 9), learned: gen.int(0, 1), spread: gen.int(1, 60), other: gen.int(0, 1000), kind: gen.float(0, 1) });
  forAll(gen.array(step, 0, 120), (steps) => {
    const arena = createArena(8);
    let kept: { at: number; clause: number[]; learned: boolean; spread: number; used: number }[] = [];
    for (const { clause, learned, spread, other, kind } of steps) {
      const at = arena.add(clause, clause.length, learned === 1, spread);
      kept.push({ at, clause, learned: learned === 1, spread, used: 0 });
      const any = kept[other % kept.length];
      if (kind < 0.3) {
        arena.forget(any.at);
        assert.ok(arena.isDead(any.at));
        kept = kept.filter((one) => one !== any);
      } else if (kind < 0.5) arena.spread(any.at, (any.spread = other));
      else if (kind < 0.7) arena.use(any.at, (any.used = other % 3));
      else if (kind < 0.8) {
        const moved = arena.compact();
        for (const one of kept) one.at = moved(one.at);
      }
      const met: number[] = [];
      arena.each((place) => met.push(place));
      assert.deepEqual(met, kept.map((one) => one.at));
      for (const one of kept) {
        assert.deepEqual([...arena.literals(one.at)], one.clause);
        assert.deepEqual([arena.sizeOf(one.at), arena.spreadOf(one.at), arena.isLearned(one.at), arena.usedOf(one.at)], [one.clause.length, one.spread, one.learned, one.used]);
      }
    }
  }, { runs: 60 });
});
