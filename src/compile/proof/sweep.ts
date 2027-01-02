/**
 * # From the inside out
 *
 * Two long calculations can be hard to compare as a whole and easy part by part. If a division in the middle was written differently,
 * everything after it looks different too. So all parts of a question are worked out for a few random numbers first. Parts that came to
 * the same each time may be the same, and the smallest of them are compared first. Where that is proven, one takes the place of the
 * other, and what is built on them becomes alike of its own accord.
 */

import { mulberry32 } from '../../lib/property.ts';
import type { Term, Terms } from './terms.ts';

const READINGS = 48;

/**
 * The same question with everything in one place that could be shown to be the same. `areSame` has to be certain when it says so, and may
 * give up.
 */
export function swept(terms: Terms, question: Term, areSame: (one: Term, other: Term) => boolean): Term {
  const random = mulberry32(11);
  const readings = Array.from({ length: READINGS }, (_, i) => terms.createReading((variable) => {
    const bits = (BigInt(Math.floor(random() * 2 ** 32)) << 32n) | BigInt(Math.floor(random() * 2 ** 32));
    // Small numbers as well, as they meet conditions that hardly any other does.
    return BigInt.asUintN(terms.widthOf(variable), i % 3 ? bits : bits & 15n);
  }));
  const looks = new Map<string, Term[]>();
  const known = new Map<Term, Term>();
  for (const term of terms.partsOf(question)) {
    if (terms.numberIn(term) !== null) continue;
    const look = `${terms.widthOf(term)}:${readings.map((read) => read(term)).join()}`;
    const now = terms.createSwap(known)(term);
    const before = looks.get(look) ?? [];
    const twin = before.find((each) => each === now || areSame(each, now));
    if (twin !== undefined) known.set(term, twin);
    else looks.set(look, [...before, now]);
  }
  return terms.createSwap(known)(question);
}
