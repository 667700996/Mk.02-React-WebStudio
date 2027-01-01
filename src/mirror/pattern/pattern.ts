/**
 * # Patterns
 *
 * An engine for regular expressions as JavaScript has them, written out from the reading of the pattern to the search in a text. A program
 * that runs in the machine of this site can use them without a word to the engine of the browser, so every one of its steps can be counted.
 *
 * The tests hold it against the engine of V8, with random patterns on random texts and with all those that the code of this site uses
 * itself. Everything in the standard of 2025 is here but one: the properties that whole texts can have, such as
 * `\p{RGI_Emoji}`, are refused with a message of their own.
 */

import { compileTree } from './compile.ts';
import { createMatcher } from './match.ts';
import { parsePattern } from './parse.ts';
import { PatternError } from './reader.ts';

export { PatternError } from './reader.ts';
export { TooManySteps } from './match.ts';

export type Match = {
  index: number;
  /** Where it ends, and where the next search would begin. */
  end: number;
  /** What was found as a whole, and then by every group. */
  captures: (string | undefined)[];
  /** Where each of them begins and ends, in pairs, and −1 for what is undefined. */
  places: Int32Array;
};

export type Pattern = {
  readonly source: string;
  readonly flags: string;
  readonly groups: number;
  /** The groups that bear each name, in the order of the text. */
  readonly names: ReadonlyMap<string, readonly number[]>;
  /** Looks for the first match from a place on, or only right there if `isFixed` is set, as it is with the flag y. */
  match(text: string, at?: number, isFixed?: boolean): Match | null;
  /** How many steps the last search took. */
  readonly steps: number;
};

const FLAGS = 'dgimsuvy';
/** More steps than any search needs that somebody would want to wait for. */
const ENOUGH = 3e7;

/**
 * Throws a PatternError if the pattern makes no sense. Its `match` throws TooManySteps if it takes more than `budget`. `patience`: after
 * how many steps it begins to note what has failed, which changes how long a search takes and never what it finds.
 */
export function compilePattern(source: string, flags = '', limits: { budget?: number; patience?: number } = {}): Pattern {
  const isKnown = [...flags].every((flag, i) => FLAGS.includes(flag) && flags.indexOf(flag) === i);
  if (!isKnown || (flags.includes('u') && flags.includes('v'))) {
    throw new PatternError(`Invalid flags supplied to RegExp constructor '${flags}'`, 0);
  }
  const parsed = parsePattern(source, flags);
  const matcher = createMatcher(compileTree(parsed), limits.budget ?? ENOUGH, limits.patience);
  const isSticky = flags.includes('y');
  return {
    source, flags, groups: parsed.groups, names: parsed.names,
    match(text, at = 0, isFixed = isSticky) {
      const places = matcher.search(text, at, isFixed);
      if (!places) return null;
      const captures: Match['captures'] = [];
      for (let i = 0; i < places.length; i += 2) captures.push(places[i] < 0 ? undefined : text.slice(places[i], places[i + 1]));
      return { index: places[0], end: places[1], captures, places };
    },
    get steps() {
      return matcher.steps;
    },
  };
}
