/**
 * # The shape of a curve
 *
 * How many pieces does a curve have, which of them are closed, where does it cross itself, and does it have a point that stands alone? A
 * picture can only suggest an answer, for a gap may be too small to see and a loop too far out. Here all of it is counted, for the whole
 * plane.
 *
 * Between two columns at which branches meet, turn back or leave for infinity, nothing happens: as many branches arrive as have set out,
 * in the same order. So it is enough to look at those columns and once between each two of them. In such a column the points are fenced
 * off from each other by fractions. Then one steps aside, so little that no branch gets over a fence on the way, and counts the branches
 * between every two fences. They all lead to the one point there. Nothing is measured, and nothing is assumed about how the curve lies.
 *
 * What comes out is a graph, and the rest is counting: its pieces, its loops, and after Euler the parts into which it cuts the plane.
 *
 * An inequality has an edge instead, and that need not be the whole curve. (x − y)² ≥ 0 holds on both sides of its line and on the line
 * as well, so there is no edge at all. Every stretch is therefore asked whether anything changes there.
 */

import { ABOVE, AT, BELOW } from '../formula/parse.ts';
import { compare, fraction, minus, plus, type Fraction } from '../numbers/fraction.ts';
import { createAt, keepsSign } from './column.ts';
import { nameOf, type Point } from './meet.ts';
import { alongX, alongY, columnAt, high, plain, resultant, turned, type Plane } from './plane.ts';
import { signOf, times, valueAt } from './poly.ts';
import { around, highOf, isRootOf, lowOf, narrow, numbersIn, rootsWithin, type Root } from './roots.ts';

/** A point of the curve in one of the columns that count. */
export type Dot = {
  /** Branches that reach it from either side, and from below and above if a whole upright line runs through it. */
  left: number;
  right: number;
  upright: number;
  /** As many of them as the curve f = 0 has here. An edge may do without some. */
  all: number;
  /** Both slopes are zero here, or an upright line runs through it. Everywhere else the curve is smooth. */
  isSingular: boolean;
  /** What it is called exactly, unless nothing special happens here. */
  name: Point | null;
};
/** A stretch of the curve between two points, by their numbers. Where it has no end, there is null. */
export type Way = readonly [from: number | null, to: number | null, isUpright?: boolean];
export type Shape = {
  dots: Dot[];
  ways: Way[];
  pieces: number;
  /** Pieces that do not reach out to infinity and are more than a point. */
  closed: number;
  lone: number;
  parts: number;
};

/** How many branches pass between each two places of a fence at a fraction x, and below and above all of it. */
function branches(f: Plane, x: Fraction, fence: readonly Fraction[]): number[] {
  const column = columnAt(f, x);
  return [...fence, null].map((place, i) => rootsWithin(column, i ? fence[i - 1] : null, place));
}

/** Tells for a formula that asks for certain signs of f where the answer changes. */
function changesOf(f: Plane, signs: number) {
  const holdsAt = (x: Fraction, y: Fraction) => (signs & [BELOW, AT, ABOVE][signOf(valueAt(columnAt(f, x), y)) + 1]) > 0;
  const holdsOn = (signs & AT) > 0;
  /** For each branch over a fraction x, from the lowest to the highest. An equation holds nowhere beside its curve, so all of it counts. */
  const alongAll = (rest: Plane, x: Fraction): boolean[] => {
    if (signs === AT) return new Array<boolean>(rootsWithin(columnAt(rest, x), null, null)).fill(true);
    const roots = numbersIn(columnAt(rest, x));
    if (!roots.length) return [];
    const middle = (a: Root, b: Root): Fraction => {
      const [low, high] = [highOf(a), lowOf(b)];
      const place = fraction(low.over * high.under + high.over * low.under, 2n * low.under * high.under);
      if (valueAt(columnAt(rest, x), place)) return place;
      for (const root of [a, b]) narrow(root, root.power + 1);
      return middle(a, b);
    };
    const one = fraction(1n);
    const places = [minus(lowOf(roots[0]), one), ...roots.slice(1).map((root, i) => middle(roots[i], root)), plus(highOf(roots[roots.length - 1]), one)];
    const holds = places.map((y) => holdsAt(x, y));
    return roots.map((_, i) => holds[i] !== holdsOn || holds[i + 1] !== holdsOn);
  };
  return { alongAll, isChange: (...places: (readonly [Fraction, Fraction])[]) => signs === AT || places.some((place) => holdsAt(...place) !== holdsOn) };
}

/** The shape of the curve f = 0, or of the edge of all points at which f has one of certain signs. */
export function shapeOf(f: Plane, signs = AT): Shape {
  const { lines, rest } = plain(f);
  const { alongAll, isChange } = changesOf(f, signs);
  const slope = alongY(rest);
  const columns = numbersIn(times(lines, high(rest) > 0 ? resultant(rest, slope) : [1n]));
  let step = 2;
  const stretches = () => columns.map((x) => around(x, step));
  for (let all = stretches(); all.some(([low], i) => i && compare(all[i - 1][1], low) > 0); all = stretches()) step += 2;

  const [dots, ways, isAlone]: [Dot[], Way[], boolean[]] = [[], [], []];
  const across = turned(rest);
  let names: Root[] | null = null;
  /** Where the branches to the right of the last column come from, from the lowest to the highest. */
  let from: (number | null)[] | null = null;
  for (const x of columns) {
    const at = createAt(x);
    const column = at.column(rest);
    const isLine = isRootOf(x, lines);
    const slopes = at.shared(column, at.column(slope));
    const singular = at.shared(slopes, at.column(alongX(rest)));
    const isAlso = [slopes, singular].map(at.counter);
    // Without a point in it, any place tells the branches that go up from those that go down.
    const found = at.fenceOf(column);
    const fence = found.length ? found : [fraction(0n)];
    const rows = fence.map((y) => columnAt(across, y));
    let [near, sides] = [step, around(x, step)];
    while (!rows.every((row) => keepsSign(row, ...sides))) sides = around(x, (near += 2));
    const [before, after] = sides.map((x) => branches(rest, x, fence));
    const beside = (y: Fraction) => sides.map((x) => [x, y] as const);

    const first = dots.length;
    for (let i = 1; i < found.length; i++) {
      const place = [found[i - 1], found[i]] as const;
      const [isTurn, isSingular] = isAlso.map((count) => count(...place) > 0);
      const isNamed = isLine || isSingular || (isTurn && before[i] !== after[i]);
      names ??= isNamed ? numbersIn(times(resultant(across, turned(slope)), resultant(across, turned([lines])))) : null;
      dots.push({ left: 0, right: 0, upright: 0, all: before[i] + after[i] + (isLine ? 2 : 0), isSingular: isLine || isSingular, name: isNamed ? { x, y: nameOf(at, column, place, names!) } : null });
      isAlone.push(!isLine && !before[i] && !after[i] && isChange(...beside(found[i])));
    }
    const ends = (counts: number[]) => counts.flatMap((count, i) => new Array<number | null>(count).fill(i && i < counts.length - 1 && found.length ? first + i - 1 : null));
    const to = ends(before);
    if (from && from.length !== to.length) throw new Error('Two columns do not agree on the branches between them.');
    const isEdge = alongAll(rest, sides[0]);
    ways.push(...to.map((end, i): Way => [from ? from[i] : null, end]).filter((_, i) => isEdge[i]));
    from = ends(after);
    if (isLine) {
      const stops = [null, ...dots.slice(first).map((_, i) => first + i), null];
      ways.push(...stops.slice(1).map((stop, i): Way => [stops[i], stop, true]).filter((_, i) => isChange(...beside(fence[i]))));
    }
  }
  const isEdge = high(rest) > 0 ? alongAll(rest, columns.length ? around(columns[columns.length - 1], step)[1] : fraction(0n)) : [];
  ways.push(...isEdge.flatMap((isIt, i): Way[] => (isIt ? [[from ? from[i] : null, null]] : [])));
  return left({ dots, ways, isAlone });
}

/** The graph without the points that belong to no stretch, unless they stand alone, and what follows from it. */
function left({ dots, ways, isAlone }: { dots: Dot[]; ways: Way[]; isAlone: boolean[] }): Shape {
  for (const [from, to, isUpright] of ways) {
    if (from !== null) dots[from][isUpright ? 'upright' : 'right']++;
    if (to !== null) dots[to][isUpright ? 'upright' : 'left']++;
  }
  const kept = dots.map((dot, i) => dot.left + dot.right + dot.upright > 0 || isAlone[i]);
  const places = kept.map((_, i) => kept.slice(0, i).filter(Boolean).length);
  const moved = ways.map(([from, to]): Way => [from === null ? null : places[from], to === null ? null : places[to]]);
  const all = dots.filter((_, i) => kept[i]);
  return { dots: all, ways: moved, ...counted(all.length, moved) };
}

function counted(dots: number, ways: readonly Way[]) {
  // The last place stands for infinity, where all that has no end comes together.
  const group = Array.from({ length: dots + 1 }, (_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i])));
  for (const [a, b] of ways) if (a !== null && b !== null) group[find(a)] = find(b);
  const isOpen = new Set(ways.flatMap(([a, b]) => (a === null ? (b === null ? [] : [find(b)]) : b === null ? [find(a)] : [])));
  const touched = new Set(ways.flat());
  const roots = group.slice(0, dots).flatMap((_, i) => (find(i) === i ? [i] : []));
  const endless = ways.filter(([a, b]) => a === null && b === null).length;
  const lone = roots.filter((i) => !touched.has(i)).length;
  const isEndless = isOpen.size + endless > 0;
  // On a sphere: parts = ways − points + pieces + 1.
  const together = roots.length - isOpen.size + (isEndless ? 1 : 0);
  return { pieces: roots.length + endless, closed: roots.length - isOpen.size - lone, lone, parts: ways.length - dots - (isEndless ? 1 : 0) + together + 1 };
}
