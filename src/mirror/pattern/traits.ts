/** What has to be known about a part of a pattern before its steps are written. */

import type { Node } from './tree.ts';
import { EVERYTHING, NOTHING, range, union, type Edges } from './sets.ts';

export type Traits = {
  /** About how many numbers its steps take. */
  size: number;
  canBeEmpty: boolean;
  /** Whether it asks for what a group has found, and whether there are groups in it. */
  asksAgain: boolean;
  hasGroups: boolean;
  /** The characters that it can begin with, unless it is empty. */
  first: Edges;
};

/** What copies of a part may come to. Above that it is better to count. */
const LARGE = 20_000;
/** What is around a part that is repeated. */
const FRAME = 12;

export const isSingle = ({ type }: Node): boolean => type === 'character' || type === 'set';

export function createTraits() {
  const known = new Map<Node, Traits>();
  const single = (first: Edges): Traits => ({ size: 3, canBeEmpty: false, asksAgain: false, hasGroups: false, first });
  const place: Traits = { ...single(NOTHING), canBeEmpty: true };

  function of(node: Node): Traits {
    let found = known.get(node);
    if (!found) known.set(node, (found = workedOut(node)));
    return found;
  }

  function workedOut(node: Node): Traits {
    if (node.type === 'character') return single(range(node.character));
    if (node.type === 'set') return single(node.set);
    if (node.type === 'same') return { ...place, asksAgain: true, first: EVERYTHING };
    if (node.type === 'edge' || node.type === 'word edge') return place;
    if (node.type === 'sequence' || node.type === 'choice') {
      const parts = (node.type === 'choice' ? node.ways : node.parts).map(of);
      const firm = node.type === 'choice' ? -1 : parts.findIndex((each) => !each.canBeEmpty);
      return {
        size: parts.reduce((size, each) => size + each.size + FRAME, 0),
        canBeEmpty: node.type === 'choice' ? parts.some((each) => each.canBeEmpty) : firm < 0,
        asksAgain: parts.some((each) => each.asksAgain),
        hasGroups: parts.some((each) => each.hasGroups),
        first: union(NOTHING, ...(firm < 0 ? parts : parts.slice(0, firm + 1)).map((each) => each.first)),
      };
    }
    const inner = of(node.inner);
    if (node.type === 'look') return { ...inner, size: inner.size + FRAME, canBeEmpty: true, first: NOTHING };
    if (node.type === 'group') return { ...inner, size: inner.size + 4, hasGroups: true };
    const size = isSingle(node.inner) ? FRAME : canCopy(node) ? copiesOf(node) * (inner.size + FRAME) : inner.size + 2 * FRAME;
    return { ...inner, size, canBeEmpty: node.least === 0 || inner.canBeEmpty };
  }

  const copiesOf = ({ least, most }: Node & { type: 'repeat' }) => (most === Infinity ? least + 1 : most);
  /** Whether a part that is repeated can be written out. */
  const canCopy = (node: Node & { type: 'repeat' }) => copiesOf(node) * (of(node.inner).size + FRAME) <= LARGE;

  return { of, canCopy };
}
