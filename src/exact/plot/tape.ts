/**
 * # A formula on tape
 *
 * The terms of a condition in the order in which they can be worked out, each step with the places of what it needs. The values come
 * first. Behind them are the steps for how each term grows along x and y, which are only worked out where the values alone do not settle
 * a place.
 */

import { parse, termsOf, type Condition } from '../formula/parse.ts';
import { print } from '../formula/print.ts';
import { createTerms, isNumber, type Step, type Term, type Terms } from '../formula/terms.ts';
import { compare, type Fraction } from '../numbers/fraction.ts';
import { createLimits } from './limits.ts';

/** So often the growth of a growth is asked for. */
const DEEPEST = 4;

export type Tape = {
  readonly steps: readonly Step[];
  readonly a: Int32Array;
  readonly b: Int32Array;
  readonly numbers: readonly (Fraction | null)[];
  /** Steps of the values at which one place can come to several that lie apart, and how many: beside a pole, and on either side of a jump. */
  readonly forks: readonly { at: number; ways: number }[];
  /** So many steps are needed for the values alone. */
  readonly bare: number;
  /** For each term that is asked about: where its value stands, and how it grows along x and y, or -1 if it does not. */
  readonly asked: readonly { at: number; alongX: number; alongY: number }[];
  /** For quotients that come to nought over nought: where, and at which steps it stands how both parts grow. */
  readonly limits: ReadonlyMap<number, Place>;
  readonly question: Question;
  readonly names: readonly string[];
  /** For those of which algebra tells the value: how much more the left side is than the right. */
  readonly apart: readonly (Fraction | null)[];
  /** The terms at one point as fractions, or null for those that do not come to one. */
  exactly(x: Fraction, y: Fraction): (Fraction | null)[];
};

type Place = {
  /** The steps of the upper part growing for the lower, of the lower one alone, and of the letter on which both depend. */
  by: number;
  under: number;
  letter: number;
  at: Fraction;
  /** Whether the growth is once more nought over nought at the same point. */
  isNested: boolean;
};

/** A condition whose terms are numbers in the list of those that are asked about. */
export type Question = { kind: 'term'; of: number; signs: number } | { kind: 'and' | 'or'; parts: Question[] };

/** A formula as it is settled, or as it is written. */
export function taped(text: string, isPlain = false): Tape {
  const { condition, terms } = parse(text, isPlain);
  return onTape(condition, terms);
}

function onTape(condition: Condition, terms: Terms): Tape {
  const order: Term[] = [];
  const placeOf = new Map<Term, number>();
  const limitOf = createLimits(terms);
  const limits = new Map<number, Place>();
  function place(term: Term | null, depth = 0): number {
    if (!term) return -1;
    let at = placeOf.get(term);
    if (at === undefined) {
      place(term.a, depth);
      place(term.b, depth);
      const limit = depth < DEEPEST ? limitOf(term) : null;
      if (limit) {
        const [by, under] = [place(limit.by, depth + 1), place(limit.under, depth + 1)];
        const inner = limits.get(by);
        limits.set(order.length, { by, under, letter: place(terms[limit.along]), at: limit.at, isNested: !!inner && compare(inner.at, limit.at) === 0 });
      }
      // It can have come up on the way, among how others grow.
      at = placeOf.get(term) ?? order.push(term) - 1;
      placeOf.set(term, at);
    }
    return at;
  }
  const all = termsOf(condition);
  const apart = new Map<Term, Fraction>();
  const values = all.map((term) => place(term));
  const bare = order.length;
  const asked = all.map((term, i) => ({ at: values[i], alongX: place(terms.slope(term, 'x')), alongY: place(terms.slope(term, 'y')) }));
  const questionOf = (of: Condition): Question => {
    if (of.kind !== 'term') return { kind: of.kind, parts: of.parts.map(questionOf) };
    if (of.apart) apart.set(of.term, of.apart);
    return { kind: 'term', of: all.indexOf(of.term), signs: of.signs };
  };
  const question = questionOf(condition);
  return {
    steps: order.map(({ step }) => step),
    a: Int32Array.from(order, (term) => place(term.a)),
    b: Int32Array.from(order, (term) => place(term.b)),
    numbers: order.map(({ value }) => value),
    forks: order.slice(0, bare).flatMap(({ step }, at) => (step === 'divide' || step === 'floor' ? [{ at, ways: 2 }] : step === 'sign' ? [{ at, ways: 3 }] : [])),
    bare,
    asked,
    limits,
    question,
    names: all.map((term) => (apart.has(term) ? 'left side − right side' : print(term, terms.called))),
    apart: all.map((term) => apart.get(term) ?? null),
    exactly(x, y) {
      // A point leaves nothing behind that another could use.
      const { at } = createTerms();
      const done = new Map<Term, Term>();
      return all.map((term) => at(term, x, y, done)).map((term) => (isNumber(term) ? term.value : null));
    },
  };
}
