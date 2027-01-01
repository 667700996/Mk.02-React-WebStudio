/**
 * # What a pattern is made of
 *
 * A character, a set of them, parts in a row, ways to choose from, and what stands in brackets or is repeated. The flags are in it already.
 */

import type { Edges } from './sets.ts';

export type Node =
  | { type: 'character'; character: number }
  | { type: 'set'; set: Edges }
  | { type: 'sequence'; parts: Node[] }
  | { type: 'choice'; ways: Node[] }
  | { type: 'group'; number: number; inner: Node }
  /** `first` and `last`: the groups inside, which are forgotten whenever it begins anew. */
  | { type: 'repeat'; inner: Node; least: number; most: number; isGreedy: boolean; first: number; last: number }
  | { type: 'look'; inner: Node; isBehind: boolean; isNegative: boolean }
  | { type: 'edge'; isEnd: boolean; isOfLine: boolean }
  | { type: 'word edge'; isNegative: boolean; word: Edges }
  /** What a group has found, once more. Of several groups with one name only one can have found something. */
  | { type: 'same'; groups: readonly number[]; isCaseBlind: boolean };

export type Parsed = {
  tree: Node;
  groups: number;
  /** The groups of each name, in the order of the text. */
  names: ReadonlyMap<string, readonly number[]>;
  /** Whether it goes through the text in whole characters. */
  isUnicode: boolean;
};
