/**
 * # Gates as clauses
 *
 * A circuit says what its outputs are, given its inputs. As clauses it says something else: which inputs and outputs go together. So it
 * can be asked in any direction. Fix the output of a multiplier, and the search looks for the factors.
 *
 * Each gate gets a variable of its own and the few clauses that tie it to its inputs, after Tseitin. A gate that was built before is used
 * again, and one that the constants settle is never built.
 */

import { not, type Formula, type Literal } from './formula.ts';

/** Variable 0 is true, always. */
export const YES: Literal = 0;
export const NO: Literal = 1;

export type Gates = ReturnType<typeof createGates>;

export function createGates() {
  const clauses: Literal[][] = [[YES]];
  const known = new Map<string, Literal>();
  let variables = 1;

  const wire = (): Literal => 2 * variables++;
  /** Something that has to hold: one of these literals is true. */
  const require = (...clause: Literal[]) => {
    if (!clause.includes(YES)) clauses.push(clause.filter((l) => l !== NO));
  };
  const once = (key: string, build: (out: Literal) => void): Literal => {
    let out = known.get(key);
    if (out === undefined) {
      out = wire();
      known.set(key, out);
      build(out);
    }
    return out;
  };

  function and(...inputs: Literal[]): Literal {
    const parts = [...new Set(inputs)].filter((l) => l !== YES).sort((a, b) => a - b);
    if (parts.some((l) => l === NO || parts.includes(not(l)))) return NO;
    if (parts.length < 2) return parts[0] ?? YES;
    return once(`&${parts}`, (out) => {
      for (const l of parts) require(not(out), l);
      require(out, ...parts.map(not));
    });
  }
  const or = (...inputs: Literal[]): Literal => not(and(...inputs.map(not)));

  function xor(a: Literal, b: Literal): Literal {
    // Signs go through to the outside, so that one gate serves for four.
    const flip = (a & 1) ^ (b & 1);
    const [x, y] = [a & ~1, b & ~1].sort((p, q) => p - q);
    if (x === y) return NO ^ flip;
    if (x === YES) return (y ^ 1) ^ flip;
    return once(`^${x},${y}`, (out) => {
      require(not(out), x, y);
      require(not(out), not(x), not(y));
      require(out, not(x), y);
      require(out, x, not(y));
    }) ^ flip;
  }

  /** `a` if the condition holds, `b` if not. */
  function choose(condition: Literal, a: Literal, b: Literal): Literal {
    if (condition & 1) return choose(not(condition), b, a);
    if (condition === YES || a === b) return a;
    if (a === YES || a === condition) return or(condition, b);
    if (a === NO || a === not(condition)) return and(not(condition), b);
    if (b === YES || b === not(condition)) return or(not(condition), a);
    if (b === NO || b === condition) return and(condition, a);
    if (a === not(b)) return not(xor(condition, a));
    if (a & 1) return not(choose(condition, not(a), not(b)));
    return once(`?${condition},${a},${b}`, (out) => {
      require(not(condition), not(a), out);
      require(not(condition), a, not(out));
      require(condition, not(b), out);
      require(condition, b, not(out));
      // These two follow from the four above, and let the search see at once what both cases agree on.
      require(not(a), not(b), out);
      require(a, b, not(out));
    });
  }

  return { wire, require, and, or, xor, choose, formula: (): Formula => ({ variables, clauses }) };
}
