/**
 * # Polynomials in x and y
 *
 * Read as polynomials in y whose numbers are themselves polynomials in x. That is not only a way to store them: if x is given, what is
 * left is a question about y alone, and all that this part of the site finds out about a curve is found by looking at one such column
 * after the other.
 *
 * Where do two curves have a point in common? The resultant answers for x: a polynomial in x alone that is zero in every column in which
 * they do. It is a determinant. Worked out at enough whole numbers x, it is known for all.
 */

import type { Term } from '../formula/terms.ts';
import { common, ONE, type Fraction } from '../numbers/fraction.ts';
import { degree, plus, primitive as shortened, quotient as quotientOf, scaled, shared as sharedOf, slopeOf, times as product, trimmed, valueAt, type Poly } from './poly.ts';

/** What stands before the n-th power of y, at place n. The last is never nought. */
export type Plane = readonly Poly[];

const cut = (rows: Poly[]): Plane => {
  while (rows.length && !rows[rows.length - 1].length) rows.pop();
  return rows;
};
export const high = (f: Plane) => f.length - 1;
export const size = (f: Plane) => f.reduce((most, row, i) => (row.length ? Math.max(most, degree(row) + i) : most), 0);
const wide = (f: Plane) => f.reduce((most, row) => Math.max(most, degree(row)), 0);

const joined = (f: Plane, g: Plane, sign: bigint): Plane => cut(Array.from({ length: Math.max(f.length, g.length) }, (_, i) => plus(f[i] ?? [], scaled(g[i] ?? [], sign))));
export function times(f: Plane, g: Plane): Plane {
  const rows = Array.from({ length: f.length && g.length ? f.length + g.length - 1 : 0 }, (): Poly => []);
  f.forEach((a, i) => g.forEach((b, j) => (rows[i + j] = plus(rows[i + j], product(a, b)))));
  return cut(rows);
}
/** With x and y the other way round. */
export const turned = (f: Plane): Plane => cut(Array.from({ length: wide(f) + 1 }, (_, i) => trimmed(f.map((row) => row[i] ?? 0n))));
export const alongX = (f: Plane): Plane => cut(f.map(slopeOf));
export const alongY = (f: Plane): Plane => f.slice(1).map((row, i) => scaled(row, BigInt(i + 1)));
/** How fast it grows on the way that leads `across` to the right for every step up. */
export const alongRay = (f: Plane, across: bigint): Plane => joined(alongY(f), alongX(f), across);

/** What all rows have in common: it is zero where the curve has a whole upright line. */
const linesIn = (f: Plane): Poly => {
  const lines = f.reduce(sharedOf, []);
  return scaled(lines, f.reduce((by, row) => row.reduce(common, by), 0n));
};
const without = (f: Plane, lines: Poly): Plane => f.map((row) => quotientOf(row, lines)!);
const primitive = (f: Plane): Plane => (f.length ? without(f, linesIn(f)) : f);

/** What is left of f, times something in x alone, when g is taken away as often as it goes. */
function remainder(f: Plane, g: Plane): Plane {
  let rest = f;
  while (rest.length >= g.length) {
    const [top, by, at] = [rest[rest.length - 1], g[g.length - 1], rest.length - g.length];
    rest = joined(rest.map((row) => product(row, by)), [...new Array<Poly>(at).fill([]), ...g.map((row) => product(row, top))], -1n);
  }
  return rest;
}

export function shared(f: Plane, g: Plane): Plane {
  if (!f.length || !g.length) return f.length ? f : g;
  const lines = sharedOf(linesIn(f), linesIn(g));
  let [one, other] = [primitive(f), primitive(g)];
  while (other.length > 1) [one, other] = [other, primitive(remainder(one, other))];
  return (other.length ? [[1n]] : one).map((row) => product(row, lines));
}

function quotient(f: Plane, g: Plane): Plane | null {
  let rest = f;
  const found = new Array<Poly>(Math.max(0, f.length - g.length + 1)).fill([]);
  while (rest.length >= g.length) {
    const at = rest.length - g.length;
    const by = quotientOf(rest[rest.length - 1], g[g.length - 1]);
    if (!by) return null;
    found[at] = by;
    rest = joined(rest, [...new Array<Poly>(at).fill([]), ...g.map((row) => product(row, by))], -1n);
  }
  return rest.length ? null : found;
}

/** The same curve with every part of it once, and the upright lines apart. */
export function plain(f: Plane): { lines: Poly; rest: Plane } {
  const lines = linesIn(f);
  const rest = without(f, lines);
  return { lines: quotientOf(shortened(lines), sharedOf(lines, slopeOf(lines)))!, rest: high(rest) > 0 ? quotient(rest, primitive(shared(rest, alongY(rest))))! : [[1n]] };
}

/** The column at a fraction x, times something above zero: a polynomial in y. */
export function columnAt(f: Plane, x: Fraction): Poly {
  const all = wide(f);
  return trimmed(f.map((row) => valueAt(row, x) * x.under ** BigInt(all - Math.max(0, degree(row)))));
}

/** A determinant in whole numbers, after Bareiss: every division on the way comes out even. */
function determinant(rows: bigint[][]): bigint {
  let [before, sign] = [1n, 1n];
  for (let k = 0; k < rows.length - 1; k++) {
    const from = rows.findIndex((row, i) => i >= k && row[k]);
    if (from < 0) return 0n;
    if (from > k) [rows[k], rows[from], sign] = [rows[from], rows[k], -sign];
    for (let i = k + 1; i < rows.length; i++) for (let j = k + 1; j < rows.length; j++) rows[i][j] = (rows[i][j] * rows[k][k] - rows[i][k] * rows[k][j]) / before;
    before = rows[k][k];
  }
  return rows.length ? sign * rows[rows.length - 1][rows.length - 1] : 1n;
}

/** Zero at every x at which both have a y in common, or at which both lose their highest power. Nought if they share a curve. */
export function resultant(f: Plane, g: Plane): Poly {
  const [m, n] = [high(f), high(g)];
  const most = Math.min(size(f) * size(g), n * wide(f) + m * wide(g));
  const values = Array.from({ length: most + 1 }, (_, x) => {
    const [a, b] = [f, g].map((one) => one.map((row) => valueAt(row, { over: BigInt(x), under: 1n })).reverse());
    const row = (numbers: bigint[], at: number) => Array.from({ length: m + n }, (_, i) => numbers[i - at] ?? 0n);
    return determinant([...Array.from({ length: n }, (_, i) => row(a, i)), ...Array.from({ length: m }, (_, i) => row(b, i))]);
  });
  // Newton: from the differences of the values, and the differences of those.
  let result: Poly = [];
  const steps: bigint[] = [];
  for (let i = 0; i <= most; i++) {
    steps.push(values[0]);
    for (let j = 0; j < values.length - 1; j++) values[j] = values[j + 1] - values[j];
    values.pop();
  }
  let ways = 1n;
  for (let i = most; i >= 0; i--) {
    result = plus(product(result, [-BigInt(i), 1n]), [steps[i] * ways]);
    result = trimmed([...result]);
    ways *= BigInt(Math.max(1, i));
  }
  return result.map((n) => n / ways);
}

/** Powers beyond this are not looked at. */
export const HIGHEST = 16;

/** One polynomial over another, and a third that is zero at every place where something on the way is divided by zero. */
export type Ratio = { plane: Plane; below: Plane; poles: Plane };
type Read = Ratio & { /** A whole number above zero that the upper one is to be divided by. */ under: bigint };
const UNIT: Plane = [[1n]];

/** A term as a quotient of polynomials, up to a number above zero, or why it is none: it holds something else, or its powers are too high. */
export function ratioOf(term: Term): Ratio | 'other' | 'high' {
  let [isHigh, isOther] = [false, false];
  const done = new Map<Term, Read | null>();
  const by = (f: Plane, n: bigint): Plane => (n === 1n ? f : f.map((row) => scaled(row, n)));
  const timesEach = (a: Read, b: Read): Read => ({ plane: times(a.plane, b.plane), below: times(a.below, b.below), poles: times(a.poles, b.poles), under: a.under * b.under });
  /** One over it. At its own poles it has no value either, though they are gone from the quotient. */
  function inverse({ plane, below, poles, under }: Read): Read | null {
    if (!plane.length) return null;
    if (size(plane)) return { plane: by(below, under), below: plane, poles: times(poles, plane), under: 1n };
    const [[n]] = plane;
    return { plane: by(below, n < 0n ? -under : under), below: UNIT, poles, under: n < 0n ? -n : n };
  }
  function raised(a: Read, n: bigint): Read | null {
    if (BigInt(Math.max(1, size(a.plane), size(a.below))) * n > HIGHEST) isHigh = true;
    return isHigh ? null : Array.from({ length: Number(n) }, () => a).reduce(timesEach, { plane: UNIT, below: UNIT, poles: a.poles, under: 1n });
  }
  const read = (term: Term): Read | null => {
    const before = done.get(term);
    if (before !== undefined) return before;
    const [a, b] = [term.a && read(term.a), term.b && read(term.b)];
    const sum = (sign: bigint): Read | null => a && b && {
      plane: joined(by(times(a.plane, b.below), b.under), by(times(b.plane, a.below), a.under), sign),
      below: times(a.below, b.below), poles: times(a.poles, b.poles), under: a.under * b.under,
    };
    const whole = (plane: Plane, under = 1n): Read => ({ plane, below: UNIT, poles: UNIT, under });
    const found = ((): Read | null => {
      const { over, under } = term.value ?? ONE;
      switch (term.step) {
        case 'number': return whole(cut([over ? [over] : []]), under);
        case 'x': return whole([[0n, 1n]]);
        case 'y': return whole([[], [1n]]);
        case 'add': return sum(1n);
        case 'subtract': return sum(-1n);
        case 'multiply': return a && b && timesEach(a, b);
        case 'power': {
          const base = a && over < 0n ? inverse(a) : a;
          return base && raised(base, over < 0n ? -over : over);
        }
        case 'divide': {
          const turned = b && inverse(b);
          return a && turned && timesEach(a, turned);
        }
        default:
          isOther = true;
          return null;
      }
    })();
    if (found && Math.max(size(found.plane), size(found.below), size(found.poles)) > HIGHEST) isHigh = true;
    const kept = isHigh ? null : found;
    done.set(term, kept);
    return kept;
  };
  return read(term) ?? (isHigh && !isOther ? 'high' : 'other');
}

/** What is left of a curve without the parts that it shares with another one, however often it has them. */
export function besides(f: Plane, g: Plane): Plane {
  let rest = f;
  for (;;) {
    const both = shared(rest, g);
    if (!rest.length || !size(both)) return rest;
    // Without a number that all of it can be divided by, it goes into the other without a rest.
    const all = both.reduce((most, row) => row.reduce(common, most), 0n);
    rest = quotient(rest, both.map((row) => row.map((n) => n / all)))!;
  }
}
