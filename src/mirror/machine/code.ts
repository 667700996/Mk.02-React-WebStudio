/**
 * # Instructions
 *
 * The machine does not walk over the tree of a program. Before a function runs for the first time it is written out as a row of small
 * steps, each a number for what to do and a number for what to do it with. Whatever a step needs it takes from the top of a stack, and
 * there it puts what comes out.
 *
 * Because the whole state of a running function is then a place in that row, a stack and its variables, it can be put aside in the middle
 * and taken up again later. Generators and everything that waits are made of that.
 */

import type { Span } from '../language/syntax.ts';
import type { Key, Obj, Shape, Value } from './values.ts';

/** A place in the program where a property is asked for, and what was found there last: whoever comes with the same shape need not look. */
export type Site = { key: Key; shape: Shape | null; place: number; holder: Obj | null; holderShape: Shape | null };

/** Where a new function finds a variable of the functions around it: among those of the one that makes it, or among what that one got. */
export type Capture = { isOwn: boolean; at: number };

export type FunctionCode = {
  name: string;
  /** How many parameters come before the first that may be missing. */
  length: number;
  /** Pairs of a step and its number. */
  words: Int32Array;
  /** For every pair, where the part of the text begins and ends that it stands for. */
  places: Int32Array;
  constants: Value[];
  sites: Site[];
  codes: FunctionCode[];
  captures: Capture[];
  /** How many variables it has. */
  slots: number;
  isArrow: boolean;
  isAsync: boolean;
  isGenerator: boolean;
  /** Whether it can stand behind `new`, and if it is a class, of which kind. */
  makes: boolean;
  isClass: boolean;
  isDerived: boolean;
  file: SourceFile;
  span: Span;
};
/** `spans`: the expressions whose values are noted, if the code was written to be watched. */
export type SourceFile = { path: string; source: string; spans: Span[] };
