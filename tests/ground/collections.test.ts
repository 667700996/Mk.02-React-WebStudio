/** The containers that everything stands on, held against the plain ones of the language. */

import assert from 'node:assert/strict';
import test from 'node:test';
import { createHeap } from '../../src/ground/collections/heap.ts';
import { createLists } from '../../src/ground/collections/lists.ts';
import { forAll, gen } from '../support/property.ts';

test('many lists in one array keep what each was given, however they grow', () => {
  const step = gen.record({ list: gen.int(0, 11), value: gen.int(-9, 9), kind: gen.float(0, 1) });
  forAll(gen.array(step, 0, 400), (steps) => {
    const lists = createLists(3, 1);
    let plain: number[][] = [[], [], []];
    for (const { list, value, kind } of steps) {
      if (kind < 0.004) {
        lists.clear();
        plain = plain.map(() => []);
      }
      if (list >= plain.length) {
        lists.grow(list + 1);
        while (plain.length <= list) plain.push([]);
      }
      lists.push(list, value);
      plain[list].push(value);
    }
    assert.deepEqual(plain.map((_, list) => lists.toArray(list)), plain);
  });
});

test('the heap gives out the highest score, also after scores have changed', () => {
  const step = gen.record({ member: gen.int(0, 30), by: gen.int(1, 50), kind: gen.float(0, 1) });
  forAll(gen.array(step, 0, 200), (steps) => {
    const scores = new Array<number>(31).fill(0);
    const heap = createHeap((a, b) => scores[a] > scores[b]);
    const inside = new Set<number>();
    for (const { member, by, kind } of steps) {
      if (kind < 0.5) {
        heap.add(member);
        inside.add(member);
      } else if (kind < 0.8) {
        scores[member] += by;
        heap.raised(member);
      } else if (inside.size > 0) {
        const top = heap.take();
        assert.equal(scores[top], Math.max(...[...inside].map((m) => scores[m])));
        assert.ok(inside.delete(top));
      }
      assert.equal(heap.size(), inside.size);
      assert.equal(heap.has(member), inside.has(member));
    }
  });
});
