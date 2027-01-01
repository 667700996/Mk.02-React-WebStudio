/**
 * Every program of this repository is read twice, here and by TypeScript. The two have to cut it into the same tokens and see the same
 * nodes in the same places with the same operators and values, which leaves no room for a difference in how they are nested.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from '../../src/mirror/language/parse.ts';
import { difference, ourNodes, ourTokens, read, repository, theirNodes, theirTokens } from './judge.ts';

const files = [...repository()].map(([path, text]) => ({ path, text, ours: parse(text, path.endsWith('x')), theirs: read(path, text) }));

test('all files have the tokens and comments that TypeScript finds in them', (t) => {
  let count = 0;
  for (const { path, text, ours, theirs } of files) {
    const tokens = ourTokens(ours);
    count += tokens.length;
    assert.equal(difference(tokens, theirTokens(theirs), text, 1), null, path);
  }
  t.diagnostic(`${count} tokens and comments in ${files.length} files`);
  assert.ok(count > 100_000);
});

test('all files are nested as TypeScript nests them', (t) => {
  let count = 0;
  for (const { path, text, ours, theirs } of files) {
    const nodes = ourNodes(ours);
    count += nodes.length;
    assert.equal(difference(nodes, theirNodes(theirs), text), null, path);
  }
  t.diagnostic(`${count} nodes`);
  assert.ok(count > 100_000);
});
