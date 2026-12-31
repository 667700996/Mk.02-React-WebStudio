/**
 * # Numbers that are not known
 *
 * What a number can be, when the numbers it is computed from can be anything within their limits.
 * Each is held in three ways at once, because each way forgets something else:
 *
 * * **Ends.** The least and the greatest value. Cheap, and blind to where a number comes from: by
 *   its ends alone, `x − x` can be anything between −1 and 1 if `x` is between 0 and 1.
 * * **A line.** A centre and a share of each unknown the number rests on. `x − x` is 0 here, and so
 *   `x − floor(x)` lies between 0 and 1 however large `x` is.
 * * **A table.** A whole number with few values gets a row for each, and what follows from it is
 *   worked out row by row. The noise picks one of 289 gradients by a chain of folds that no line
 *   describes. A table of 289 rows does.
 *
 * The answer is what all three allow. It has to hold for every GPU that keeps to the WGSL
 * specification, and that leaves a GPU much freedom (§ 15.7): a result may be rounded up or down, a
 * function may be off by a few units in the last place, a number below 2⁻¹²⁶ may count as 0, and where
 * a number could overflow or be none at all, anything may come out. So here, too, it is anything.
 */

import { LAST_SIGNED, LAST_UNSIGNED, type Comparison, type Scalar } from './ir.ts';

/** `centre + Σ share × unknown ± rest`, where every unknown lies between −1 and 1. */
type Line = { centre: number; shares: ReadonlyMap<number, number>; rest: number };
/** The ends for each value of the whole number `of`. `sharp`: in most rows they are the same. */
type Table = { of: number; low: Float64Array; high: Float64Array; sharp: boolean };

export type Reach = {
  /** The least and the greatest value. Both infinite: it can be anything, and no number at all. */
  readonly low: number;
  readonly high: number;
  /** Whether it is a whole number for certain. A float counts as one only up to 2²⁴. */
  readonly whole: boolean;
  readonly line: Line | null;
  readonly table: Table | null;
};

/** The distance between two neighbouring 32-bit numbers is at most this share of their size. */
const UNIT = 2 ** -23;
/** Below this a number may count as 0. */
const TINY = 2 ** -126;
/** What the 64 bits of this program itself may lose in a sum, as a share of what is added. */
const LOST = 2 ** -50;
/** Up to here every whole number has a place of its own in 32 bits. */
const EXACT = 2 ** 24;
/** Rows a table may have. */
const ROWS = 640;

const cell = new Float32Array(1);
const bits = new Int32Array(cell.buffer);

/** The first 32-bit number that is not below `x`, nor below `x` and a `rest` that 64 bits did not hold. */
export function up(x: number, rest = 0): number {
  const near = Math.fround(x);
  if (near < x || (near === x && rest > 0)) {
    cell[0] = near;
    bits[0] += near >= 0 ? 1 : -1;
    // A zero has two ways of being written, and only one of them can be counted on from.
    return near === 0 ? 2 ** -149 : cell[0] < 0 && cell[0] > -TINY ? 0 : cell[0];
  }
  return near < 0 && near > -TINY ? 0 : near;
}
export const down = (x: number, rest = 0): number => 0 - up(-x, -rest);

let unknowns = 0;
/** For tests: numbers are the same from run to run. */
export const forget = () => void (unknowns = 0);

const spread = ({ shares, rest }: Line) => {
  let sum = rest;
  for (const share of shares.values()) sum += Math.abs(share);
  return sum;
};

/** An unknown of its own, anywhere between two ends. */
const unknown = (low: number, high: number): Line => ({ centre: (low + high) / 2, shares: new Map(low === high ? [] : [[(unknowns += 1), (high - low) / 2]]), rest: 0 });

/** It can be anything, and no number at all. */
const ANYTHING: Reach = { low: -Infinity, high: Infinity, whole: false, line: null, table: null };
export const isAnything = ({ low }: { low: number }) => low === -Infinity;

/** Everything that is known about a number, brought together. */
function reach(low: number, high: number, { whole = false, line = null, table = null }: Partial<Reach> = {}): Reach {
  if (line) {
    const wide = spread(line);
    const slack = (Math.abs(line.centre) + wide) * LOST;
    const [least, most] = [line.centre - wide - slack, line.centre + wide + slack];
    low = Math.max(low, down(least));
    high = Math.min(high, up(most));
  }
  if (table) {
    let [least, most] = [Infinity, -Infinity];
    for (let i = 0; i < table.low.length; i++) {
      if (table.low[i] < least) least = table.low[i];
      if (table.high[i] > most) most = table.high[i];
    }
    low = Math.max(low, least);
    high = Math.min(high, most);
  }
  if (!(low > -Infinity && high < Infinity)) return ANYTHING;
  if (whole) {
    [low, high] = [Math.ceil(low), Math.floor(high)];
    // One whose rows mostly leave the number open says less than a new one, which has a row for each value.
    if (high > low && high - low < ROWS && !table?.sharp) {
      const rows = Float64Array.from({ length: high - low + 1 }, (_, i) => low + i);
      table = { of: (unknowns += 1), low: rows, high: rows, sharp: true };
    }
  } else {
    // What may count as 0 has a 0 within its limits.
    if (low > 0 && low < TINY) low = 0;
    if (high < 0 && high > -TINY) high = 0;
  }
  if (low > high) low = high; // Only where no value is possible at all.
  if (low === high) line = table = null;
  else if (!line && !table) line = unknown(low, high);
  return { low: low + 0, high: high + 0, whole, line, table };
}

/** `integer`: it is of a type that has whole numbers only, and all of them. */
export const exactly = (value: number, integer = false): Reach => (Number.isFinite(value) ? { low: value, high: value, whole: Number.isInteger(value) && (integer || Math.abs(value) <= EXACT), line: null, table: null } : ANYTHING);
export const between = (low: number, high: number, whole = false): Reach => (low === high && (low === 0 || Math.abs(low) >= TINY) ? exactly(low, whole) : reach(low, high, { whole }));
const TRUTH = (yes: boolean, no: boolean): Reach => (yes === no ? { low: 0, high: 1, whole: true, line: null, table: null } : exactly(Number(yes)));

/** Whatever type a number has, this it cannot leave. */
export const anything = (scalar: Scalar): Reach =>
  scalar === 'f32' ? ANYTHING : scalar === 'bool' ? TRUTH(true, true) : scalar === 'u32' ? between(0, 2 ** 32 - 1, true) : between(-(2 ** 31), 2 ** 31 - 1, true);

const isPoint = ({ low, high }: Reach) => low === high;
const size = ({ low, high }: Reach) => Math.max(Math.abs(low), Math.abs(high));
const lineOf = (x: Reach): Line | null => x.line ?? (isPoint(x) ? { centre: x.low, shares: new Map(), rest: 0 } : null);

/** `a × one + b × other`, with `more` on top of what is not accounted for. */
function blend(one: Line, a: number, other: Line, b: number, centre: number, more: number): Line {
  const shares = new Map<number, number>();
  // How large the numbers are that are added here: so much of them may be lost, though little remains.
  let whole = Math.abs(a * one.centre) + Math.abs(b * other.centre) + Math.abs(centre);
  for (const [id, share] of one.shares) {
    shares.set(id, a * share);
    whole += Math.abs(a * share);
  }
  for (const [id, share] of other.shares) {
    const sum = (shares.get(id) ?? 0) + b * share;
    whole += Math.abs(b * share);
    if (sum) shares.set(id, sum);
    else shares.delete(id);
  }
  return { centre, shares, rest: Math.abs(a) * one.rest + Math.abs(b) * other.rest + more + whole * LOST };
}

/** A line whose value strays by `units` in the last place, and by `more` where a number counted as 0. */
const rounded = (line: Line, more: number, units = 1): Line => ({ ...line, rest: line.rest + (Math.abs(line.centre) + spread(line)) * units * UNIT + more });

type Ends = (low: number, high: number, otherLow: number, otherHigh: number) => [number, number];

/** The same rule for the ends of each row that two tables share, or of one table beside a number without one. */
function rowsOf(a: Reach, b: Reach, ends: Ends): Table | null {
  let [one, other] = [a.table, b.table];
  if (!one && !other) return null;
  // Rows for different numbers do not go together. The table that says less is left out, and its ends remain.
  if (one && other && one.of !== other.of) {
    if (one.sharp === other.sharp ? one.low.length < other.low.length : other.sharp) one = null;
    else other = null;
  }
  const { of, low: { length } } = (one ?? other)!;
  const [low, high] = [new Float64Array(length), new Float64Array(length)];
  let closed = 0;
  for (let i = 0; i < length; i++) {
    const [l, h] = ends(one ? one.low[i] : a.low, one ? one.high[i] : a.high, other ? other.low[i] : b.low, other ? other.high[i] : b.high);
    if (!(l > -Infinity && h < Infinity)) return null;
    low[i] = l;
    high[i] = h;
    if (l === h) closed += 1;
  }
  return { of, low, high, sharp: closed * 2 > length };
}

/** A sum of two 32-bit numbers, and what 64 bits lose of it where one is very much larger. */
function sum(a: number, b: number): [number, number] {
  const all = a + b;
  const part = all - a;
  return [all, a - (all - part) + (b - part)];
}
const sums: Ends = (a, b, c, d) => [down(...sum(a, c)), up(...sum(b, d))];
const differences: Ends = (a, b, c, d) => [down(...sum(a, -d)), up(...sum(b, -c))];
const products: Ends = (a, b, c, d) => {
  if (a === b && c === d) return [down(a * c), up(a * c)];
  const [p, q, r, s] = [a * c, a * d, b * c, b * d];
  return [down(Math.min(p, q, r, s)), up(Math.max(p, q, r, s))];
};
const squares: Ends = (a, b) => [down(a > 0 ? a * a : b < 0 ? b * b : 0), up(Math.max(a * a, b * b))];

/** Ends moved apart by some units in the last place: how far a function may be off, though not past 0. */
const looser = (low: number, high: number, units: number): [number, number] => {
  const [least, most] = [down(low - (Math.abs(low) + TINY) * units * UNIT), up(high + (Math.abs(high) + TINY) * units * UNIT)];
  return [low >= 0 ? Math.max(0, least) : least, high <= 0 ? Math.min(0, most) : most];
};

/** WGSL lets a quotient be off by 2.5 units, and promises nothing where the divisor is very small or very large. */
const OF_QUOTIENT = 2.5 + 2 ** -20;
const quotients: Ends = (a, b, c, d) => {
  if ((c < TINY && d > -TINY) || Math.max(-c, d) > 2 ** 126) return [-Infinity, Infinity];
  const [p, q, r, s] = [a / c, a / d, b / c, b / d];
  return looser(Math.min(p, q, r, s), Math.max(p, q, r, s), OF_QUOTIENT);
};

/** Whole numbers stay whole as long as every one of them has its place, also before it is rounded. */
const stayWhole = (a: Reach, b: Reach, [low, high]: readonly number[]) => a.whole && b.whole && low >= -EXACT && high <= EXACT;

export function add(a: Reach, b: Reach, sign: 1 | -1 = 1): Reach {
  if (isAnything(a) || isAnything(b)) return ANYTHING;
  if (isPoint(b) && b.low === 0) return a;
  const rule = sign > 0 ? sums : differences;
  const ends = rule(a.low, a.high, b.low, b.high);
  const [one, other] = [lineOf(a), lineOf(b)];
  const whole = stayWhole(a, b, ends);
  const line = one && other && blend(one, 1, other, sign, one.centre + sign * other.centre, 0);
  return reach(...ends, { whole, line: line && (whole ? line : rounded(line, 4 * TINY)), table: rowsOf(a, b, rule) });
}

export function multiply(a: Reach, b: Reach): Reach {
  if (isAnything(a) || isAnything(b)) return ANYTHING;
  // The same number twice, not only two with the same ends.
  const square = a === b;
  const rule = square ? squares : products;
  const ends = rule(a.low, a.high, b.low, b.high);
  const [one, other] = [lineOf(a), lineOf(b)];
  let line: Line | null = null;
  if (one && other) {
    const [wide, wider] = [spread(one), spread(other)];
    line = square ? blend(one, 2 * one.centre, { centre: 0, shares: new Map(), rest: 0 }, 0, one.centre ** 2 + wide ** 2 / 2, wide ** 2 / 2)
      : blend(one, other.centre, other, one.centre, one.centre * other.centre, wide * wider);
  }
  const whole = stayWhole(a, b, ends);
  return reach(...ends, { whole, line: line && (whole ? line : rounded(line, (2 + size(a) + size(b)) * TINY)), table: rowsOf(a, b, rule) });
}

export function divide(a: Reach, b: Reach): Reach {
  if (isAnything(a) || isAnything(b)) return ANYTHING;
  const ends = quotients(a.low, a.high, b.low, b.high);
  const line = isPoint(b) && a.line && isAnything({ low: ends[0] }) === false ? rounded(blend(a.line, 1 / b.low, a.line, 0, a.line.centre / b.low, 0), (2 + 1 / Math.abs(b.low)) * TINY, OF_QUOTIENT) : null;
  return reach(...ends, { line, table: rowsOf(a, b, quotients) });
}

/** This is exact. */
export function negate(a: Reach): Reach {
  if (isAnything(a)) return a;
  const { line, table } = a;
  return reach(-a.high, -a.low, { whole: a.whole, line: line && blend(line, -1, line, 0, -line.centre, 0), table: table && { ...table, low: table.high.map((x) => -x), high: table.low.map((x) => -x) } });
}

/** A function that only rises and is exact, applied to both ends. */
function rising(a: Reach, f: (x: number) => number, whole = a.whole): Reach {
  if (isAnything(a)) return a;
  const ends = (low: number, high: number): [number, number] => [f(low), f(high)];
  return reach(...ends(a.low, a.high), { whole, table: rowsOf(a, a, ends) });
}

/**
 * The part behind the point is an unknown between 0 and 1, and `floor` takes it away. `within` looks
 * at a piece of that way only.
 */
export function floor(a: Reach, within: readonly [number, number] = [0, 1]): Reach {
  if (a.whole || isAnything(a)) return a;
  const [low, high] = [Math.floor(a.low), Math.floor(a.high)];
  const whole = low >= -EXACT && high <= EXACT;
  if (a.table || !a.line || low === high) return rising(a, Math.floor, whole);
  const part = unknown(...within);
  return reach(low, high, { whole, line: blend(a.line, 1, part, -1, a.line.centre - part.centre, 2 * TINY) });
}

export function abs(a: Reach): Reach {
  if (a.low >= 0 || isAnything(a)) return a;
  if (a.high <= 0) return negate(a);
  const ends: Ends = (low, high) => (low >= 0 ? [low, high] : high <= 0 ? [-high, -low] : [0, Math.max(-low, high)]);
  return reach(...ends(a.low, a.high, 0, 0), { whole: a.whole, table: rowsOf(a, a, ends) });
}

/** Rounding can lift it to 1. */
export function fract(a: Reach): Reach {
  if (isAnything(a)) return a;
  const ends: Ends = (low, high) => (Math.floor(low) === Math.floor(high) ? [down(low - Math.floor(low)), up(high - Math.floor(high))] : [0, 1]);
  return reach(...ends(a.low, a.high, 0, 0), { table: rowsOf(a, a, ends) });
}

/** With no number on one side, WGSL does not promise the other: then an end stays open, and it is anything. */
export function extreme(a: Reach, b: Reach, most: boolean): Reach {
  // If one is always the greater, it is the answer, with all that is known about it.
  const apart = gap(a, b);
  if (apart.low >= 0) return most ? a : b;
  if (apart.high <= 0) return most ? b : a;
  const pick = most ? Math.max : Math.min;
  const ends: Ends = (l, h, m, i) => [pick(l, m), pick(h, i)];
  return reach(...ends(a.low, a.high, b.low, b.high), { whole: a.whole && b.whole, table: rowsOf(a, b, ends) });
}

/** WGSL has it as `1.0 / inverseSqrt(x)`, which may be off by 2 units and the quotient by 2.5. That √0 is 0 is taken for granted. */
export function sqrt(a: Reach): Reach {
  if (a.low < 0) return ANYTHING;
  const ends: Ends = (low, high) => looser(Math.sqrt(low), Math.sqrt(high), 5);
  return reach(...ends(a.low, a.high, 0, 0), { table: rowsOf(a, a, ends) });
}

export function exp(a: Reach): Reach {
  if (isAnything(a)) return a;
  const units = (x: number) => 4 + 2 * Math.abs(x);
  // However small, it is above 0.
  const ends: Ends = (low, high) => [looser(Math.exp(low), 0, units(low))[0], looser(0, Math.max(Math.exp(high), TINY * UNIT), units(high))[1]];
  return reach(...ends(a.low, a.high, 0, 0), { table: rowsOf(a, a, ends) });
}

/** How far a sine or a cosine may be off. */
const OF_WAVE = 2 ** -11;
/** `turn`: how far the function is ahead of a cosine. Beyond half a turn WGSL promises nothing; that it stays as small as long as an angle still means something is taken for granted. */
export function wave(a: Reach, turn: number): Reach {
  if (size(a) > EXACT) return ANYTHING;
  const ends: Ends = (low, high) => {
    const top = (at: number) => low < -Math.PI || high > Math.PI || Math.ceil((low - at) / (2 * Math.PI)) <= Math.floor((high - at) / (2 * Math.PI));
    const [one, other] = [Math.cos(low - turn), Math.cos(high - turn)];
    return [down((top(turn + Math.PI) ? -1 : Math.min(one, other)) - OF_WAVE), up((top(turn) ? 1 : Math.max(one, other)) + OF_WAVE)];
  };
  return reach(...ends(a.low, a.high, 0, 0), { table: rowsOf(a, a, ends) });
}

/** How far `a` is above `b`, without rounding. */
function gap(a: Reach, b: Reach): { low: number; high: number } {
  let [low, high] = [a.low - b.high, a.high - b.low];
  if (a.table && b.table?.of === a.table.of) {
    const { low: one, high: other } = a.table;
    [low, high] = [Math.max(low, one.reduce((least, x, i) => Math.min(least, x - b.table!.high[i]), Infinity)), Math.min(high, other.reduce((most, x, i) => Math.max(most, x - b.table!.low[i]), -Infinity))];
  }
  const [one, other] = [lineOf(a), lineOf(b)];
  if (one && other) {
    const line = blend(one, 1, other, -1, one.centre - other.centre, a.whole && b.whole ? 0 : 2 * TINY);
    const wide = spread(line) * (1 + LOST);
    [low, high] = [Math.max(low, line.centre - wide), Math.min(high, line.centre + wide)];
  }
  return { low, high };
}

/** Whether a comparison can hold, and whether it can fail. */
export function compare(operator: Comparison, a: Reach, b: Reach): Reach {
  if (isAnything(a) || isAnything(b)) return TRUTH(true, true);
  const { low, high } = gap(a, b);
  switch (operator) {
    case '<': return TRUTH(low < 0, high >= 0);
    case '>': return TRUTH(high > 0, low <= 0);
    case '<=': return TRUTH(low <= 0, high > 0);
    case '>=': return TRUTH(high >= 0, low < 0);
    case '==': return TRUTH(low <= 0 && high >= 0, low !== 0 || high !== 0);
    default: return TRUTH(low !== 0 || high !== 0, low <= 0 && high >= 0);
  }
}

/** 0 or 1, as a number that goes on being computed with. */
export const asNumber = (truth: Reach): Reach => (isPoint(truth) ? truth : reach(0, 1, { whole: true }));

/** 1 from `edge` on, and 0 below it. */
export function step(edge: Reach, x: Reach): Reach {
  const certain = compare('>=', x, edge);
  if (isPoint(certain)) return certain;
  const ends: Ends = (low, high, least, most) => [low >= most ? 1 : 0, high >= least ? 1 : 0];
  return reach(0, 1, { whole: true, table: rowsOf(x, edge, ends) });
}

/** Another number within the same limits: what is known of one says nothing about the other. */
export const another = ({ low, high, whole }: Reach): Reach => reach(low, high, { whole });

/** Another number within limits that are a little wider, unless it is known exactly. */
export function roomier(x: Reach): Reach {
  const room = (x.high - x.low) / 64;
  return isPoint(x) || isAnything(x) ? x : reach(down(x.low - room), up(x.high + room), { whole: x.whole });
}

/** A whole number that takes fewer values than its table has rows gets a table of its own. */
export const settled = (x: Reach): Reach => (x.whole && x.table && x.table.low.length > x.high - x.low + 1 ? another(x) : x);

/** One of two, and it is not known which. */
export function either(a: Reach, b: Reach): Reach {
  if (a === b) return a;
  return reach(Math.min(a.low, b.low), Math.max(a.high, b.high), { whole: a.whole && b.whole, line: a.line === b.line ? a.line : null });
}

/** What is left of a number once a comparison with it has turned out one way. */
export function narrowed(a: Reach, low: number, high: number): Reach {
  if (isAnything(a) || (low <= a.low && high >= a.high)) return a;
  return reach(Math.max(a.low, low), Math.min(a.high, high), a);
}

/** A float turned into a whole number is cut off, and kept within its type. */
export function truncated(a: Reach, to: 'i32' | 'u32'): Reach {
  const [least, most] = to === 'u32' ? [0, LAST_UNSIGNED] : [-(2 ** 31), LAST_SIGNED];
  return isAnything(a) ? anything(to) : rising(a, (x) => Math.min(most, Math.max(least, Math.trunc(x))), true);
}

/** A whole number turned into a float: beyond 2²⁴ it is rounded, and no longer one that can be relied on. */
export const widened = (a: Reach): Reach => (a.low >= -EXACT && a.high <= EXACT ? a : reach(down(a.low), up(a.high)));
