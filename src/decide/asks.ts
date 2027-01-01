/**
 * # What can be asked
 *
 * The questions of the page as plain data, so that they fit into an address and into a message to a worker. Each has bounds that keep it
 * within what a browser can hold, and most of what lies within them is settled in seconds.
 */

import { dominoes, evenlySpaced, factorsOf, party, pythagoras, sameSum, schur, type Question } from './questions.ts';
import { FormulaError, parseDimacs } from './sat/formula.ts';

export type Ask =
  | { kind: 'factors'; n: number }
  | { kind: 'party'; people: number; friends: number; strangers: number }
  | { kind: 'pythagoras'; n: number }
  | { kind: 'schur'; n: number; colours: number }
  | { kind: 'spaced'; n: number; length: number }
  /** `apart`: whether the two corners that are missing lie on one diagonal, or at the ends of one edge of the board. */
  | { kind: 'dominoes'; side: number; apart: boolean }
  | { kind: 'sum'; width: number }
  | { kind: 'text'; text: string };

/** The least and the most that each number of a question can be. */
export const BOUNDS = {
  factors: { n: [4, 2 ** 31] },
  party: { people: [3, 18], friends: [3, 5], strangers: [3, 5] },
  pythagoras: { n: [5, 5000] },
  schur: { n: [2, 60], colours: [2, 4] },
  spaced: { n: [3, 180], length: [3, 5] },
  dominoes: { side: [2, 12] },
  sum: { width: [1, 16] },
} as const;

export function questionFor(ask: Ask): Question {
  switch (ask.kind) {
    case 'factors': return factorsOf(BigInt(ask.n));
    case 'party': return party(ask.people, ask.friends, ask.strangers);
    case 'pythagoras': return pythagoras(ask.n);
    case 'schur': return schur(ask.n, ask.colours);
    case 'spaced': return evenlySpaced(ask.n, ask.length);
    case 'dominoes': return dominoes(ask.side, [0, ask.apart ? ask.side * ask.side - 1 : ask.side - 1]);
    case 'sum': return sameSum(ask.width);
    case 'text': {
      const formula = parseDimacs(ask.text);
      if (formula.clauses.length === 0) throw new FormulaError('there is no clause here yet', 1);
      return {
        formula,
        name: (v) => `Variable ${v + 1}`,
        read: (model) => ({ kind: 'values', values: Array.from({ length: formula.variables }, (_, v) => Boolean(model[v])) }),
        holds: (answer) => answer.kind === 'values' && formula.clauses.every((clause) => clause.some((l) => answer.values[l >> 1] === ((l & 1) === 0))),
      };
    }
  }
}

/** Questions that took this search more than some seconds when they were tried, or that it never settled. */
export function isHard(ask: Ask): boolean {
  switch (ask.kind) {
    case 'factors': return ask.n > 2 ** 24;
    case 'party': return (ask.friends === 4 && ask.strangers === 4 && ask.people > 17) || (Math.min(ask.friends, ask.strangers) === 3 && Math.max(ask.friends, ask.strangers) === 5 && ask.people > 13);
    case 'schur': return ask.colours === 4 && ask.n > 44;
    case 'spaced': return ask.length === 5 && ask.n > 177;
    case 'dominoes': return ask.apart && ask.side > 11;
    default: return false;
  }
}

/** Cases that one would have to look at to answer by trying, as a power: so many choices, so many times. */
export function casesOf(ask: Exclude<Ask, { kind: 'text' }>): [choices: number, times: number] {
  switch (ask.kind) {
    case 'factors': return [Math.floor(Math.sqrt(ask.n)) - 1, 1];
    case 'party': return [2, (ask.people * (ask.people - 1)) / 2];
    case 'schur': return [ask.colours, ask.n];
    case 'pythagoras':
    case 'spaced': return [2, ask.n];
    // Each corner that is missing takes two places with it, unless two corners share one.
    case 'dominoes': return [2, 2 * ask.side * (ask.side - 1) - (ask.side === 2 && !ask.apart ? 3 : 4)];
    case 'sum': return [2, 3 * ask.width];
  }
}

/** The address of a question, and the question of an address. Null for one that is not within bounds. */
export function printAsk(ask: Ask): string {
  return new URLSearchParams(Object.entries(ask).map(([key, value]) => [key, String(value)])).toString();
}

export function readAsk(address: string): Ask | null {
  const { kind, ...rest } = Object.fromEntries(new URLSearchParams(address));
  if (kind === 'text') return rest.text ? { kind, text: rest.text } : null;
  if (!kind || !Object.hasOwn(BOUNDS, kind)) return null;
  const numbers: Record<string, number | boolean> = {};
  for (const [name, [least, most]] of Object.entries(BOUNDS[kind as keyof typeof BOUNDS] as Record<string, readonly [number, number]>)) {
    const value = Number(rest[name]);
    if (!Number.isInteger(value) || value < least || value > most) return null;
    numbers[name] = value;
  }
  if (kind === 'dominoes') numbers.apart = rest.apart !== 'false';
  return { kind, ...numbers } as Ask;
}
