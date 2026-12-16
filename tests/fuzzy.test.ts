import assert from 'node:assert/strict';
import test from 'node:test';
import { fuzzyMatch } from '../src/lib/fuzzy.ts';

test('an empty query matches everything without highlights', () => {
  assert.deepEqual(fuzzyMatch('  ', 'About'), { score: 0, indices: [] });
});

test('matches subsequences and reports the matched indices', () => {
  assert.deepEqual(fuzzyMatch('sw', 'Selected work')?.indices, [0, 9]);
  assert.equal(fuzzyMatch('zz', 'Selected work'), null);
});

test('ranks word starts above matches inside a word, and substrings above subsequences', () => {
  const score = (query: string, text: string) => fuzzyMatch(query, text)?.score ?? -Infinity;
  assert.ok(score('work', 'Selected work') > score('work', 'Network'));
  assert.ok(score('con', 'Contact') > score('con', 'Colophon'));
});
