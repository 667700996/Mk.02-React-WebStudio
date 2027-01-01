/**
 * # Nought over nought
 *
 * At x = 0 the quotient `sin(x)/x` has no value, and close by it is close to one. Bounds do not see that: above the line and below it
 * there can be nought, and nought over nought can be anything. But if both are nought at the same point, each has come from there by
 * growing, and their quotient lies between the least and the most that the one grows for what the other does. That is the mean value
 * theorem of Cauchy. It needs that the lower part always grows, or always falls, on either side of that point.
 *
 * It holds along a line, so both parts have to depend on x alone or on y alone.
 */

import { compare, fraction, minus, ONE, over, ZERO, type Fraction } from '../numbers/fraction.ts';
import { createTerms, isNumber, type Term, type Terms } from '../formula/terms.ts';

export type Limit = {
  along: 'x' | 'y';
  at: Fraction;
  /** How the upper part grows for what the lower does, and the lower alone. */
  by: Term;
  under: Term;
};

export function createLimits(terms: Terms) {
  const { at } = createTerms();
  const known = new Map<Term, string>();
  function lettersOf(term: Term): string {
    let found = known.get(term);
    if (found === undefined) {
      const [a, b] = [term.a ? lettersOf(term.a) : '', term.b ? lettersOf(term.b) : ''];
      found = term.step === 'x' || term.step === 'y' ? term.step : a === b || !b ? a : a ? 'xy' : b;
      known.set(term, found);
    }
    return found;
  }
  const valueOf = (term: Term, where: Fraction): Fraction | null => {
    const value = at(term, where, where);
    return isNumber(value) ? value.value : null;
  };
  /** The place where a line through two points of a term would be zero. If the term is no line, it is only a guess. */
  function zeroOf(term: Term): Fraction | null {
    const [here, there] = [valueOf(term, ZERO), valueOf(term, ONE)];
    return here && there && compare(here, there) !== 0 ? over(here, minus(here, there)) : null;
  }

  /** Whether nothing in a term that comes from numbers alone was divided by nought. */
  const isSound = ({ step, a, b }: Term): boolean => !(step === 'divide' && isNumber(b!, ZERO)) && [a, b].every((part) => !part || isSound(part));

  return ({ step, a, b }: Term): Limit | null => {
    if (step !== 'divide') return null;
    const along = lettersOf(b!);
    if ((along !== 'x' && along !== 'y') || lettersOf(a!) !== along) return null;
    const place = [fraction(0n), zeroOf(b!)].find((where) => where && [a!, b!].every((part) => valueOf(part, where)?.over === 0n));
    const [up, under] = [a!, b!].map((part) => terms.slope(part, along));
    // A root of x has no slope at nought, and how it grows close by would lead back to where it came from.
    return place && up && under && [up, under].every((part) => isSound(at(part, place, place))) ? { along, at: place, by: terms.divide(up, under), under } : null;
  };
}
