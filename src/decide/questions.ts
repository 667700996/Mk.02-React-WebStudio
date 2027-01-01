/**
 * # Questions worth asking
 *
 * Each can be said in one sentence, none can be settled by looking, and all are the same to the search: a list of clauses. A question
 * brings along what its variables stand for, so that an answer can be read back and tested against the sentence itself, by code that has
 * never heard of clauses.
 */

import { literal, not, type Formula, type Literal } from './sat/formula.ts';
import { createGates, type Gates } from './sat/gates.ts';
import { add, constantWord, equalWords, freeWord, less, multiply, readWord, type Word } from './sat/words.ts';

type Model = ArrayLike<number>;

export type Answer =
  | { kind: 'factors'; factors: [bigint, bigint] }
  /** Colours of the numbers from 1 up. */
  | { kind: 'colours'; colours: number[] }
  /** Colours of the pairs of so many people, as (a, b) with a < b in lexical order. */
  | { kind: 'pairs'; people: number; colours: number[] }
  /** For each square of a board, the number of the tile that covers it, or −1 where there is no square. */
  | { kind: 'tiles'; side: number; tiles: number[] }
  /** What two circuits make of the same three numbers. */
  | { kind: 'sums'; inputs: bigint[]; sums: [bigint, bigint] }
  /** One value for each variable of a formula that nobody explained. */
  | { kind: 'values'; values: boolean[] };

export type Question = {
  formula: Formula;
  name(variable: number): string;
  read(model: Model): Answer;
  /** Whether the answer is right, by the sentence and not by the clauses. */
  holds(answer: Answer): boolean;
};

const bitsFor = (n: bigint) => n.toString(2).length;

/** The wires that come in have names. All others are what some gate says. */
function nameWires(words: Record<string, Word>): (variable: number) => string {
  const names = new Map<number, string>();
  for (const [name, word] of Object.entries(words)) word.forEach((l, bit) => names.set(l >> 1, `Bit ${bit} of ${name}`));
  return (variable) => names.get(variable) ?? (variable === 0 ? 'What is always true' : `Gate ${variable}`);
}

/** Which two numbers above 1 give `n`? A multiplier is built, its output is held at `n`, and it is run backwards. */
export function factorsOf(n: bigint): Question {
  const gates = createGates();
  const width = bitsFor(n);
  // The smaller of two factors is at most the root, so half the bits will do for it.
  const small = freeWord(gates, Math.ceil(width / 2));
  const large = freeWord(gates, Math.max(1, width - 1));
  const product = multiply(gates, small, large);
  gates.require(equalWords(gates, product, constantWord(n, width)));
  const one = constantWord(1, 1);
  gates.require(less(gates, one, small));
  gates.require(not(less(gates, large, small)));
  return {
    formula: gates.formula(),
    name: nameWires({ 'the smaller factor': small, 'the larger factor': large }),
    read: (model) => ({ kind: 'factors', factors: [readWord(small, model), readWord(large, model)] }),
    holds: (answer) => answer.kind === 'factors' && answer.factors[0] > 1n && answer.factors[1] > 1n && answer.factors[0] * answer.factors[1] === n,
  };
}

/** One variable for each thing and colour, or a single one if there are two colours. */
function colouring(things: number, colours: number) {
  const clauses: Literal[][] = [];
  const is = (thing: number, colour: number): Literal => (colours === 2 ? literal(thing, colour === 0) : literal(thing * colours + colour));
  if (colours > 2) for (let t = 0; t < things; t++) clauses.push(Array.from({ length: colours }, (_, c) => is(t, c)));
  return {
    formula: { variables: colours === 2 ? things : things * colours, clauses },
    /** These must not all have one colour. */
    forbid(group: readonly number[]) {
      for (let c = 0; c < colours; c++) clauses.push(group.map((t) => not(is(t, c))));
    },
    /** By symmetry the colours can be named in the order in which they come up. */
    begin: (thing: number) => clauses.push([is(thing, 0)]),
    read: (model: Model) => Array.from({ length: things }, (_, t) => {
      for (let c = 0; c < colours; c++) if (Boolean(model[is(t, c) >> 1]) === ((is(t, c) & 1) === 0)) return c;
      return -1;
    }),
  };
}

const oneColour = (colours: readonly number[], group: readonly number[]) => group.every((t) => colours[t] === colours[group[0]]);

/** Colours for 1 to `n` such that no group, given as numbers from 1 up, is of one colour. */
function colourNumbers(n: number, colours: number, groups: readonly (readonly number[])[]): Question {
  const { formula, forbid, begin, read } = colouring(n, colours);
  const name = (v: number) => (colours === 2 ? `Number ${v + 1}` : `Number ${Math.floor(v / colours) + 1} in colour ${(v % colours) + 1}`);
  for (const group of groups) forbid(group.map((x) => x - 1));
  begin(0);
  return {
    formula,
    name,
    read: (model) => ({ kind: 'colours', colours: read(model) }),
    holds: (answer) => answer.kind === 'colours' && answer.colours.length === n && answer.colours.every((c) => c >= 0 && c < colours)
      && groups.every((group) => !oneColour(answer.colours, group.map((x) => x - 1))),
  };
}

/** Can 1 to `n` be coloured so that a² + b² = c² never holds within one colour? */
export function pythagoras(n: number, colours = 2): Question {
  const groups: number[][] = [];
  for (let a = 1; a <= n; a++) {
    for (let b = a + 1; a * a + b * b <= n * n; b++) {
      const c = Math.round(Math.sqrt(a * a + b * b));
      if (c * c === a * a + b * b) groups.push([a, b, c]);
    }
  }
  return colourNumbers(n, colours, groups);
}

/** Can 1 to `n` be coloured so that a + b = c never holds within one colour? */
export function schur(n: number, colours: number): Question {
  const groups: number[][] = [];
  for (let a = 1; a <= n; a++) for (let b = a; a + b <= n; b++) groups.push(a === b ? [a, a + b] : [a, b, a + b]);
  return colourNumbers(n, colours, groups);
}

/** Can 1 to `n` be coloured so that no `length` of them at equal distances are of one colour? */
export function evenlySpaced(n: number, length: number, colours = 2): Question {
  const groups: number[][] = [];
  for (let from = 1; from <= n; from++) {
    for (let by = 1; from + by * (length - 1) <= n; by++) groups.push(Array.from({ length }, (_, i) => from + i * by));
  }
  return colourNumbers(n, colours, groups);
}

function* groupsOf(people: number, size: number, from = 0): Generator<number[]> {
  if (size === 0) yield [];
  else for (let a = from; a <= people - size; a++) for (const rest of groupsOf(people, size - 1, a + 1)) yield [a, ...rest];
}

/** The place of the pair (a, b), a < b, among all pairs of so many people. */
const pairOf = (people: number, a: number, b: number) => (a * (2 * people - a - 1)) / 2 + b - a - 1;

/**
 * Among so many people, can it be that no `friends` all know each other and no `strangers` are all strangers? Where it cannot any more is
 * a Ramsey number.
 */
export function party(people: number, friends: number, strangers: number): Question {
  const formula: Formula = { variables: (people * (people - 1)) / 2, clauses: [] };
  const among = (group: readonly number[]) => group.flatMap((a, i) => group.slice(i + 1).map((b) => pairOf(people, a, b)));
  const sides = [[...groupsOf(people, friends)].map(among), [...groupsOf(people, strangers)].map(among)];
  sides.forEach((groups, colour) => {
    for (const pairs of groups) formula.clauses.push(pairs.map((pair) => literal(pair, colour === 1)));
  });
  const pairs = [...groupsOf(people, 2)];
  return {
    formula,
    name: (v) => `Guests ${pairs[v][0] + 1} and ${pairs[v][1] + 1}`,
    read: (model) => ({ kind: 'pairs', people, colours: Array.from({ length: formula.variables }, (_, i) => (model[i] ? 0 : 1)) }),
    holds: (answer) => answer.kind === 'pairs' && sides.every((groups, colour) => groups.every((pairs) => pairs.some((pair) => answer.colours[pair] !== colour))),
  };
}

/** Can a square board, with some squares sawn off, be covered by dominoes? Squares are numbered row by row. */
export function dominoes(side: number, missing: readonly number[]): Question {
  const there = (x: number, y: number) => x < side && y < side && !missing.includes(y * side + x);
  const tiles: [number, number][] = [];
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (!there(x, y)) continue;
      if (there(x + 1, y)) tiles.push([y * side + x, y * side + x + 1]);
      if (there(x, y + 1)) tiles.push([y * side + x, (y + 1) * side + x]);
    }
  }
  const over: number[][] = Array.from({ length: side * side }, () => []);
  tiles.forEach((tile, i) => tile.forEach((square) => over[square].push(i)));
  const clauses: Literal[][] = [];
  over.forEach((ways, square) => {
    if (missing.includes(square)) return;
    clauses.push(ways.map((i) => literal(i)));
    ways.forEach((a, i) => ways.slice(i + 1).forEach((b) => clauses.push([literal(a, false), literal(b, false)])));
  });
  return {
    formula: { variables: tiles.length, clauses },
    name: (v) => `A tile on squares ${tiles[v][0] + 1} and ${tiles[v][1] + 1}`,
    read(model) {
      const board = new Array<number>(side * side).fill(-1);
      tiles.forEach((tile, i) => model[i] && tile.forEach((square) => (board[square] = i)));
      return { kind: 'tiles', side, tiles: board };
    },
    holds(answer) {
      if (answer.kind !== 'tiles') return false;
      const squares = new Map<number, number[]>();
      answer.tiles.forEach((tile, square) => squares.set(tile, [...(squares.get(tile) ?? []), square]));
      return [...squares].every(([tile, [a, b, ...more]]) =>
        tile === -1 ? [a, b, ...more].every((square) => square === undefined || missing.includes(square))
          : more.length === 0 && b !== undefined && (b - a === side || (b - a === 1 && b % side !== 0)));
    },
  };
}

/** Do two circuits that both add three numbers ever differ? The first adds from the left, the second from the right. */
export function sameSum(width: number): Question {
  /** Both circuits, for whatever stands on the wires that come in. */
  const build = (gates: Gates, [a, b, c]: readonly Word[]): Word[] => [add(gates, add(gates, a, b), c), add(gates, a, add(gates, b, c))];
  const gates = createGates();
  const [a, b, c] = [freeWord(gates, width), freeWord(gates, width), freeWord(gates, width)];
  const [left, right] = build(gates, [a, b, c]);
  gates.require(not(equalWords(gates, left, right)));
  return {
    formula: gates.formula(),
    name: nameWires({ 'the first number': a, 'the second number': b, 'the third number': c }),
    read: (model) => ({ kind: 'sums', inputs: [a, b, c].map((word) => readWord(word, model)), sums: [readWord(left, model), readWord(right, model)] }),
    // With numbers on their wires, the circuits come down to numbers by themselves, without any search.
    holds(answer) {
      if (answer.kind !== 'sums' || answer.inputs.length !== 3 || answer.inputs.some((n) => n < 0n || n >> BigInt(width))) return false;
      const sums = build(createGates(), answer.inputs.map((n) => constantWord(n, width))).map((word) => readWord(word, [1]));
      return sums[0] !== sums[1] && sums.every((sum, i) => sum === answer.sums[i]);
    },
  };
}
