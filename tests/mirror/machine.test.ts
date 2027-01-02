/**
 * The machine held against the engine that runs these tests. Both are given the same text, and what the program tells has to be the same
 * word for word. The short programs stand for the corners of the language, one topic each, and the random ones for everything between.
 */

import test from 'node:test';
import { agree } from '../support/engines.ts';
import { forAll } from '../support/property.ts';
import { PROGRAMS } from './cornerPrograms.ts';
import { wholePrograms } from './wholePrograms.ts';

for (const [name, text] of Object.entries(PROGRAMS)) test(name, () => agree(text));

test('whatever a random program tells, it tells in both engines', () => {
  forAll(wholePrograms, (text) => agree(text));
});
