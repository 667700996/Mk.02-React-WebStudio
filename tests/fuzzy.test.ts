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

import { forAll, gen } from './support/property.ts';

const word = gen.array(gen.pick([...'abcdefghijklmnopqrstuvwxyz -/·']), 1, 24);

test('reported indices are strictly increasing and point at the query characters', () => {
  forAll(gen.record({ text: word, picks: gen.array(gen.float(0, 1), 1, 6) }), ({ text, picks }) => {
    const label = text.join('');
    // Build a query that is guaranteed to be a subsequence of the label.
    const positions = [...new Set(picks.map((p) => Math.floor(p * label.length)))].sort((a, b) => a - b);
    const query = positions.map((i) => label[i]).join('').replace(/\s/g, '');
    if (!query) return;
    const match = fuzzyMatch(query, label);
    assert.ok(match, `"${query}" should match "${label}"`);
    match.indices.forEach((index, i) => assert.ok(i === 0 || index > match.indices[i - 1]));
    assert.equal(match.indices.map((i) => label[i].toLowerCase()).join(''), query.toLowerCase());
  }, { runs: 400 });
});

test('matching is case-insensitive and never matches a character the text lacks', () => {
  forAll(word, (letters) => {
    const label = letters.join('');
    assert.deepEqual(fuzzyMatch(label.toUpperCase().trim(), label)?.indices.length ?? 0, label.trim() ? label.trim().length : 0);
    assert.equal(fuzzyMatch(`${label}#`, label), null);
  });
});
