/**
 * # A column at an exact place
 *
 * Where a curve turns or crosses itself, x is mostly no fraction but the root of some polynomial m. To say how many points the curve has
 * right there, not just close by, one has to calculate with that number itself. This is done with polynomials in it, of which only what
 * is left after a division by m is kept. As m cannot be split, such a rest stands for zero only if it is nought, so the question that no
 * number of digits can settle becomes a glance.
 *
 * Which of two such numbers is larger is then a matter of digits, and there are as many as it takes. The points of the column are counted
 * by the chain of Sturm: a row of rests whose signs, read at two places, say how many different roots lie between the two. It does not
 * mind if two branches meet in one of them.
 */

import { fraction, type Fraction } from '../numbers/fraction.ts';
import type { Plane } from './plane.ts';
import { contentOf, degree, front, plus, scaled, signOf, slopeOf, times as product, trimmed, valueAt, type Poly } from './poly.ts';
import { narrow, type Root } from './roots.ts';

/** A number made of the root, as a polynomial in it. */
type Number = Poly;
/** A polynomial in y with such numbers, that of the lowest power first. */
export type Column = readonly Number[];
/** Places between which there is one root each. They are none themselves. */
export type Fence = readonly Fraction[];

export type At = ReturnType<typeof createAt>;

export function createAt(root: Root) {
  // Times what stands in front of m, the root is one of a polynomial with a one in front, and rests stay whole.
  const { poly } = root;
  const by = front(poly);
  const whole = poly.map((n, i) => (i < degree(poly) ? n * by ** BigInt(degree(poly) - 1 - i) : 1n));

  function rest(p: bigint[]): Number {
    for (let top = p.length - 1; top >= degree(whole); top--) {
      const factor = p[top];
      if (factor) for (let i = 0; i < whole.length; i++) p[top - degree(whole) + i] -= factor * whole[i];
    }
    return trimmed(p.slice(0, degree(whole)));
  }
  const times = (a: Number, b: Number): Number => rest([...product(a, b)]);

  /** The sign of a number. Unless it is nought it has one, and enough digits of the root show it. */
  function sign(number: Number): number {
    if (number.length < 2) return signOf(number[0] ?? 0n);
    for (;; narrow(root, root.power + 16)) {
      const power = BigInt(Math.max(0, root.power));
      const [start, step] = root.power < 0 ? [root.low << BigInt(-root.power), 1n << BigInt(-root.power)] : [root.low, 1n];
      const [low, high] = [start * by, (start + step) * by];
      let [least, most] = [0n, 0n];
      for (let i = number.length - 1, unit = 1n; i >= 0; i--, unit <<= power) {
        const ends = [least * low, least * high, most * low, most * high];
        const add = number[i] * unit;
        [least, most] = [ends.reduce((a, b) => (a < b ? a : b)) + add, ends.reduce((a, b) => (a > b ? a : b)) + add];
      }
      if (least > 0n) return 1;
      if (most < 0n) return -1;
    }
  }

  /** The column of a polynomial at this x, times something above zero. */
  function column(f: Plane): Column {
    const most = Math.max(0, ...f.map(degree));
    return cut(f.map((row) => rest(row.map((n, i) => n * by ** BigInt(most - i)))));
  }

  /** The rest of one column divided by another, times something above zero. */
  function left(a: Column, b: Column): Column {
    const top = b[b.length - 1];
    const isBelow = sign(top) < 0;
    const size = isBelow ? scaled(top, -1n) : top;
    let now = a;
    while (now.length >= b.length) {
      const factor = scaled(now[now.length - 1], isBelow ? 1n : -1n);
      const at = now.length - b.length;
      now = shortened(cut(now.map((number, i) => (i < at ? times(number, size) : plus(times(number, size), times(factor, b[i - at]))))));
    }
    return now;
  }

  function shared(a: Column, b: Column): Column {
    while (b.length) [a, b] = [b, left(a, b)];
    return a;
  }

  function chainOf(a: Column): Column[] {
    const chain = [a, a.slice(1).map((number, i) => scaled(number, BigInt(i + 1)))];
    while (chain[chain.length - 1].length > 1) {
      const next = left(chain[chain.length - 2], chain[chain.length - 1]);
      if (!next.length) break;
      chain.push(next.map((number) => scaled(number, -1n)));
    }
    return chain.filter((one) => one.length);
  }

  function signAt(a: Column, y: Fraction): number {
    let value: Number = [];
    let power = 1n;
    for (let i = a.length - 1; i >= 0; i--, power *= y.under) value = plus(scaled(value, y.over), scaled(a[i], power));
    return sign(value);
  }

  /** Counts the different roots of a column between two places that are none. Without a place it goes on for ever. */
  function counter(a: Column) {
    const chain = chainOf(a);
    const known = new Map<string, number>();
    const changes = (y: Fraction | null, far: 1 | -1) => {
      const key = y ? `${y.over}/${y.under}` : String(far);
      let count = known.get(key);
      if (count === undefined) {
        const signs = chain.map((one) => (y ? signAt(one, y) : sign(one[one.length - 1]) * (far < 0 && one.length % 2 === 0 ? -1 : 1))).filter(Boolean);
        known.set(key, (count = signs.filter((one, i) => i && one !== signs[i - 1]).length));
      }
      return count;
    };
    return (low: Fraction | null, high: Fraction | null) => changes(low, -1) - changes(high, 1);
  }

  /** A place in the middle of two, or a little beside it, at which none of some columns is zero. */
  function between(low: Fraction, high: Fraction, columns: readonly Column[]): Fraction {
    for (let [part, of] = [1n, 2n]; ; [part, of] = [of + 1n, 2n * of]) {
      const place = fraction(low.over * high.under * (of - part) + high.over * low.under * part, low.under * high.under * of);
      if (columns.every((one) => signAt(one, place))) return place;
    }
  }

  /** A fence between all roots of a column: one more place than there are roots, or none if there is no root. */
  function fenceOf(a: Column): Fence {
    const count = counter(a);
    const all = count(null, null);
    if (!all) return [];
    let reach = 1n;
    while (count(fraction(-reach), fraction(reach)) !== all || !signAt(a, fraction(reach)) || !signAt(a, fraction(-reach))) reach *= 2n;
    const cut = (low: Fraction, high: Fraction): Fraction[] => {
      const here = count(low, high);
      if (here < 2) return here ? [high] : [];
      const middle = between(low, high, [a]);
      return [...cut(low, middle), ...cut(middle, high)];
    };
    return [fraction(-reach), ...cut(fraction(-reach), fraction(reach))];
  }

  return { root, column, shared, counter, signAt, between, fenceOf };
}

const cut = (numbers: Number[]): Column => {
  while (numbers.length && !numbers[numbers.length - 1].length) numbers.pop();
  return numbers;
};
/** Without what all whole numbers in it have in common. */
const shortened = (a: Column): Column => {
  const all = contentOf(a.flat());
  const by = all < 0n ? -all : all;
  return by > 1n ? a.map((number) => number.map((n) => n / by)) : a;
};

/** Whether a polynomial keeps its sign from one fraction to another, as far as a quick look can tell. */
export function keepsSign(p: Poly, low: Fraction, high: Fraction): boolean {
  // Taylor's series from the lower end: what its first part says has to be more than all others can do on the way.
  const width = fraction(high.over * low.under - low.over * high.under, high.under * low.under);
  let [value, others, ways] = [0n, 0n, 1n];
  let numbers = p;
  for (let i = 0; numbers.length; numbers = slopeOf(numbers), i++, ways *= BigInt(i)) {
    const here = (valueAt(numbers, low) * low.under ** BigInt(i)) / ways;
    const size = (here < 0n ? -here : here) * width.over ** BigInt(i) * width.under ** BigInt(degree(p) - i);
    if (i) others += size;
    else value = size;
  }
  return value > others;
}
