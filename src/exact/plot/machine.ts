/**
 * # What a machine has to answer
 *
 * A place on the picture is given in whole numbers: a pixel has `PARTS` parts on each side, counted from the top left corner of the
 * picture. A machine works out what the terms of a formula can be there, and says of each only which signs it may have. There are two
 * machines, one with the floats of the processor and one with whole numbers of any length, and whatever is decided from their answers is
 * written once for both.
 */

import { ABOVE, AT, BELOW } from '../formula/parse.ts';
import type { Step } from '../formula/terms.ts';
import type { Tape } from './tape.ts';

export const PARTS = 65_536;

/**
 * A window on the plane. The left edge of its first pixel is `column · step` and its upper edge `row · step`, so that every corner of
 * every pixel is an exact number, however deep the picture goes.
 */
export type Frame = { /** `digits · 2^power` is the width of a pixel. */ digits: number; power: number; column: bigint; row: bigint; width: number; height: number };

/** The signs a term may have in a place are bits like those of `parse.ts`. Two more say what else can happen there. */
export const NOWHERE = 8;
export const JUMPS = 16;

/** How much is known of a value in a place, from nothing at all to everything. */
export const NONE = 0;
export const MAYBE = 1;
export const SOMETHING = 2;
export const SMOOTH = 3;

/** So many steps are taken by cases at once. */
const MOST_FORKS = 3;
/** Which way is taken at a fork. The third is only there for a sign, which can be zero as well. */
export const LOWER = 1;
export const UPPER = 2;
export const MIDDLE = 3;
/** Goes through all ways to take these steps. */
export function throughCases(forks: Tape['forks'], taken: Uint8Array, visit: () => void): void {
  const open = forks.slice(0, MOST_FORKS);
  const go = (next: number): void => {
    if (next === open.length) return visit();
    const { at, ways } = open[next];
    for (let way = LOWER; way <= ways; way++) {
      taken[at] = way;
      go(next + 1);
    }
    taken[at] = 0;
  };
  go(0);
}

export const signsOn = (isBelow: boolean, isAt: boolean, isAbove: boolean) => (isBelow ? BELOW : 0) | (isAt ? AT : 0) | (isAbove ? ABOVE : 0);
/**
 * Whether a step never comes to zero, told from the signs that its parts can have and from the number that stands with it. A machine
 * rounds what is too small for it to zero, and yet `exp(−1000)` is not zero.
 */
export function staysOff(step: Step, a: number, b: number, n: number): boolean {
  const isOneSided = (signs: number) => !(signs & BELOW) || !(signs & ABOVE);
  const turned = (b & AT) | (b & BELOW ? ABOVE : 0) | (b & ABOVE ? BELOW : 0);
  switch (step) {
    case 'number': return n !== 0;
    case 'exp': case 'side': return true;
    case 'power': return n < 0 || !(a & AT);
    case 'divide': case 'root': case 'abs': case 'atan': case 'sign': return !(a & AT);
    case 'multiply': case 'min': case 'max': return !((a | b) & AT);
    case 'add': return !(a & b & AT) && isOneSided(a | b);
    case 'subtract': return !(a & b & AT) && isOneSided(a | turned);
    default: return false;
  }
}

/** The same with all else that is known of a term. */
export const signsFor = (known: number, signs: number) => (known === NONE ? NOWHERE : signs | (known === MAYBE ? NOWHERE | JUMPS : known === SOMETHING ? JUMPS : 0));

export type Machine = {
  readonly tape: Tape;
  readonly frame: Frame;
  /** Works out all terms for a place, from `left` to `right` and from `top` to `bottom`. */
  look(left: number, top: number, right: number, bottom: number): void;
  /** Works out the same place once more by how the terms grow, which is closer where it is small. */
  sharpen(): void;
  /**
   * Works out the same place by cases. Beside a pole a quotient is far above zero or far below and nothing between, and a number rounded
   * down is one whole number or the next. Taken together the cases have fewer signs than all that lies between them.
   */
  fork(): void;
  /** The signs that a term may have in the place looked at last. */
  signs(term: number): number;
  /** The ends of its value there as people write them. */
  spell(term: number): [low: string, high: string];
};
