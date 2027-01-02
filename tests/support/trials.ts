/** The tests of this site as its pages offer them, read from the disk, and programs of one's own that run in the same way. */

import { readFileSync } from 'node:fs';
import { link } from '../../src/atlas/linker.ts';
import { createTrials } from '../../src/atlas/trials.ts';
import type { Piece } from '../../src/mirror/trial/trial.ts';
import { importGraph, ROOT } from '../../scripts/imports.ts';

const textOf = (path: string) => readFileSync(`${ROOT}/${path}`, 'utf8');
export const site = (() => {
  const all = [...importGraph(['src', 'tests']).keys()].filter((path) => !path.endsWith('.d.ts'));
  const own = link(new Map(all.filter((path) => path.startsWith('src/')).map((path) => [path, textOf(path)])));
  return { own, trials: createTrials(own.files, new Map(all.filter((path) => path.startsWith('tests/')).map((path) => [path, textOf(path)]))) };
})();
export const pieces = new Map<string, Piece>(site.trials.files.map((path) => [path, { text: textOf(path), needs: site.trials.meaningsIn(path) }]));

export const OWN = { test: 'own.test.ts', name: 'runs', path: 'own.ts' };
/** A program of one's own, imported by a test that only calls it. */
export function pieceWith(code: string, call: string) {
  const own = new Map(pieces);
  own.set('own.ts', { text: code, needs: {} });
  own.set('own.test.ts', { text: `import test from 'node:test'; import * as own from './own.ts'; test('runs', () => { ${call} }); test('another', () => own.never());`, needs: { ...site.trials.meaningsIn('tests/contact.test.ts'), './own.ts': 'own.ts' } });
  return own;
}
