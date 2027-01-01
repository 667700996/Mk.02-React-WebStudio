/**
 * # What a search claims
 *
 * “Yes” can be checked by anyone: put the answer in and look. “No” is a claim about every possible answer, and a search that has gone
 * wrong says it as easily as one that is right. So the search writes down each clause it finds and each it forgets. Whoever doubts it can
 * follow the list, and at its end has to find the empty clause, which nothing makes true.
 */

import { createTape } from '../../ground/collections/tape.ts';
import { spoken, type Formula, type Literal } from './formula.ts';

export type Proof = ReturnType<typeof createProof>;

export function createProof() {
  const tape = createTape();
  let added = 0;
  let written = 0;

  function write(literals: ArrayLike<number>, size: number, removed: boolean) {
    written += 1;
    tape.push((size << 1) | (removed ? 1 : 0));
    for (let i = 0; i < size; i++) tape.push(literals[i]);
  }

  return {
    /** A clause that follows from those before it. */
    add(literals: ArrayLike<number>, size = literals.length) {
      write(literals, size, false);
      added += 1;
    },
    /** A clause that is not needed any more. */
    remove: (literals: ArrayLike<number>, size = literals.length) => write(literals, size, true),
    steps: () => added,
    entries: () => written,
    words: () => tape.written(),
  };
}

/** Goes through a list as `createProof` keeps it. The literals are only lent: they change with the next one. */
export function* stepsOf(words: Int32Array): Generator<{ removed: boolean; literals: Int32Array }> {
  for (let at = 0; at < words.length;) {
    const size = words[at] >> 1;
    yield { removed: (words[at] & 1) !== 0, literals: words.subarray(at + 1, at + 1 + size) };
    at += size + 1;
  }
}

/** As the checkers of the yearly solver competition read it: a clause to a line, and a “d” before one that is dropped. */
export function printProof(words: Int32Array): string {
  const lines: string[] = [];
  for (const { removed, literals } of stepsOf(words)) lines.push(`${removed ? 'd ' : ''}${Array.from(literals, (l) => `${spoken(l)} `).join('')}0\n`);
  return lines.join('');
}

/**
 * A proof with its reasons. Clauses are numbered: first those of the formula from 0 up, then the new ones. Each new clause names the ones
 * it follows from, in the order in which they are to be used.
 */
export type Reasoned = { formula: Formula; steps: { id: number; literals: Literal[]; because: number[] }[] };
