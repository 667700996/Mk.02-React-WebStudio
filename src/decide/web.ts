/**
 * # The web of a question
 *
 * Clauses have no place anywhere, yet they have a shape. Two variables that stand in one clause pull on each other, and everything that
 * stands in none is left out. Laid out by those pulls alone, a multiplier turns out to be a sheet of adders and a party turns out to be a
 * knot, although nobody drew either.
 */

import type { Formula } from './sat/formula.ts';

export type Web = {
  variables: Int32Array<ArrayBuffer>;
  /** Two dots for each link. */
  pairs: Int32Array<ArrayBuffer>;
  /** The links of clause c stand in `links` from start[c] up to start[c + 1]. */
  start: Int32Array;
  links: Int32Array;
};

/** Up to three variables are all tied to each other. More of them form a ring, or a long clause would drown the rest. */
export function webOf({ variables, clauses }: Formula): Web {
  const dotOf = new Int32Array(variables).fill(-1);
  const named: number[] = [];
  const pairs: number[] = [];
  const links: number[] = [];
  const start = new Int32Array(clauses.length + 1);
  const known = new Map<number, number>();
  clauses.forEach((clause, c) => {
    const dots = [...new Set(clause.map((l) => l >> 1))].map((v) => {
      if (dotOf[v] < 0) dotOf[v] = named.push(v) - 1;
      return dotOf[v];
    });
    const ties = dots.length > 2 ? dots.length : dots.length - 1;
    for (let i = 0; i < ties; i++) {
      const [a, b] = [dots[i], dots[(i + 1) % dots.length]];
      const key = Math.min(a, b) * variables + Math.max(a, b);
      let link = known.get(key);
      if (link === undefined) {
        link = pairs.push(a, b) / 2 - 1;
        known.set(key, link);
      }
      links.push(link);
    }
    start[c + 1] = links.length;
  });
  return { variables: Int32Array.from(named), pairs: Int32Array.from(pairs), start, links: Int32Array.from(links) };
}

/**
 * How much of a proof leans on each link, given how often its steps name each clause: 0 for not at all, and otherwise the share of all
 * links that are named no more often than this one.
 */
export function leaningOn({ pairs, start, links }: Web, uses: ArrayLike<number>): Float32Array<ArrayBuffer> {
  const times = new Float64Array(pairs.length / 2);
  for (let c = 0; c < uses.length; c++) for (let i = start[c]; i < start[c + 1]; i++) times[links[i]] += uses[c];
  const sorted = times.filter((many) => many > 0).sort();
  /** The rank and not the number, as one clause may be named ten times and another ten thousand times. */
  const share = new Map(Array.from(sorted, (many, i) => [many, (i + 1) / sorted.length] as const));
  return Float32Array.from(times, (many) => share.get(many) ?? 0);
}
