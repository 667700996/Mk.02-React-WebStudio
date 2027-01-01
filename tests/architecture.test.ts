/** The systems stand on each other in one order, and the engines know nothing of pages. */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { importGraph, reaching, ROOT } from '../scripts/imports.ts';
import { IMPURE, LAYERS, layerOf, violations } from '../scripts/layers.ts';

const graph = importGraph();

test('no module imports from a layer above or beside its own', () => {
  assert.deepEqual(violations(graph), []);
});

test('the check notices an import that goes the wrong way', () => {
  const wrong = new Map([['src/ground/bits.ts', ['src/decide/solver.ts']], ['src/decide/solver.ts', ['src/ground/bits.ts']]]);
  assert.deepEqual(violations(wrong), ['src/ground/bits.ts (ground) must not import src/decide/solver.ts (decide)']);
});

test('engines name neither React nor the page', () => {
  const engines = [...graph.keys()].filter((file) => layerOf(file)?.pure);
  assert.ok(engines.length > 20);
  assert.deepEqual(engines.filter((file) => IMPURE.test(readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))), []);
});

test('every module of src belongs to a layer', () => {
  assert.deepEqual([...graph.keys()].filter((file) => file.startsWith('src/') && !layerOf(file)), []);
  assert.ok(LAYERS.every(({ at }) => at.endsWith('/')));
});

test('a change reaches those who import it, and those who import them', () => {
  const small = new Map([['a', []], ['b', ['a']], ['c', ['b']], ['d', []]]);
  assert.deepEqual([...reaching(small, ['a'])].sort(), ['a', 'b', 'c']);
});
