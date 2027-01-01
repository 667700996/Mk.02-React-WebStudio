/**
 * # The whole plane in a few words
 *
 * A picture ends at its edge. For a formula that is made of powers alone there is more to say: how many pieces the curve has, however far
 * out, and every point at which something happens to it. The same is worked out twice, once in columns from left to right and once in
 * rows from bottom to top, and only what both agree on is told.
 */

import { many } from '../../ground/plural.ts';
import { ABOVE, AT, BELOW, parse, type Condition } from '../formula/parse.ts';
import { common, compare, fraction, minus, over, plus, superscript, times as product, type Fraction } from '../numbers/fraction.ts';
import { widthOf } from '../plot/frames.ts';
import type { Frame } from '../plot/machine.ts';
import { meeting, type Point } from './meet.ts';
import { besides, HIGHEST, plain, ratioOf, size, times, turned, type Plane, type Ratio } from './plane.ts';
import { degree, signOf, type Poly } from './poly.ts';
import { digits, lowOf, narrow, rootsOf, type Root } from './roots.ts';
import { isTipAt } from './rays.ts';
import { shapeOf, type Dot, type Shape } from './shape.ts';

export type Kind = 'meeting' | 'crossing' | 'lone' | 'tip' | 'through' | 'left' | 'right' | 'lowest' | 'highest';
export type Spot = Point & { kind: Kind; /** Branches that end here. */ branches: number };
export type Facts = Pick<Shape, 'pieces' | 'closed' | 'lone' | 'parts'>;
/** Why nothing is said: something besides powers, powers that are too high, places that a division takes out, conditions that are joined otherwise, or no letter left. */
export type Why = 'other' | 'high' | 'gaps' | 'joined' | 'flat';
export type Finding =
  /** For an inequality it is about the edge. If there is none, `holds` tells whether it is true everywhere or nowhere. */
  | { kind: 'shape'; facts: Facts; spots: Spot[]; isEdge: boolean; holds: boolean }
  | { kind: 'meeting'; spots: Spot[]; /** There cannot be more than this, after Bézout. */ most: number }
  | { kind: 'shared' }
  | { kind: 'none'; why: Why };

type Curve = { plane: Plane; signs: number };
/** The same condition without the parts that hold no letter, or what it comes to if that settles it. */
function settled(condition: Condition): Condition | boolean {
  if (condition.kind === 'term') {
    const ratio = ratioOf(condition.term);
    return typeof ratio === 'string' || size(ratio.plane) + size(ratio.poles) > 0 ? condition : (condition.signs & signAt(ratio.plane)) > 0;
  }
  const isAnd = condition.kind === 'and';
  const parts = condition.parts.map(settled).filter((part) => part !== isAnd);
  if (parts.includes(!isAnd)) return !isAnd;
  return parts.length > 1 ? { kind: condition.kind, parts: parts as Condition[] } : parts[0] ?? isAnd;
}
/**
 * A quotient without its line. It is zero where the upper part is and the lower is not, and it has the sign of their product. That is
 * all there is to say if no point falls out: one at which both are zero, or one of an edge that would belong to the answer.
 */
function undivided({ plane, below, poles }: Ratio, signs: number): Curve | Why {
  if (signs === AT) {
    const curve = besides(plane, poles);
    return curve.length && !meeting(curve, poles)?.length ? { plane: curve, signs } : 'gaps';
  }
  if (signs & AT || !plane.length) return 'gaps';
  // A square above zero changes no sign, and puts a zero where there is no value.
  const isCovered = !size(besides(poles, below));
  const all = times(times(plane, below), isCovered ? [[1n]] : times(poles, poles));
  return size(all) > HIGHEST ? 'high' : { plane: all, signs };
}
/** All curves of a formula as one: where any of its equations holds, one factor is zero. */
function curveOf(condition: Condition): Curve | Why {
  if (condition.kind === 'term') {
    const ratio = ratioOf(condition.term);
    return typeof ratio === 'string' ? ratio : size(ratio.poles) ? undivided(ratio, condition.signs) : { plane: ratio.plane, signs: condition.signs };
  }
  const parts = condition.parts.map(curveOf);
  const why = parts.find((part) => typeof part === 'string');
  if (why) return why;
  const curves = parts as Curve[];
  if (condition.kind === 'and' || curves.some(({ signs }) => signs !== AT)) return 'joined';
  const plane = curves.map((curve) => curve.plane).reduce(times);
  return size(plane) > HIGHEST ? 'high' : { plane, signs: AT };
}
const signAt = (plane: Plane) => [BELOW, AT, ABOVE][signOf(plane[0]?.[0] ?? 0n) + 1];

const isSame = (a: Root, b: Root) => a.index === b.index && a.poly.length === b.poly.length && a.poly.every((n, i) => n === b.poly[i]);
const branchesAt = ({ left, right, upright }: Dot) => left + right + upright;
const turnAt = (dot: Dot | undefined) => (dot ? Math.sign(dot.right - dot.left) : 0);
/**
 * What happens at a point, from the branches on either side of it, seen along x and along y. If two of them turn back in neither way,
 * they have the same direction, and the curve runs on. If they turn back in both, they come from the same side and end in a tip. In one
 * way alone it may be a tip that points along an axis or a bend. Then `isTip` has to tell.
 */
function kindOf(across: Dot, down: Dot | undefined, isTip: (isAcross: boolean) => boolean): Kind {
  const branches = branchesAt(across);
  if (branches !== 2) return branches ? 'crossing' : 'lone';
  const [turnsX, turnsY] = [turnAt(across), turnAt(down)];
  if (!turnsX && !turnsY) return 'through';
  if ((turnsX && turnsY) || isTip(turnsX !== 0)) return 'tip';
  return turnsX ? (turnsX > 0 ? 'left' : 'right') : turnsY > 0 ? 'lowest' : 'highest';
}
const factsOf = ({ pieces, closed, lone, parts }: Shape): Facts => ({ pieces, closed, lone, parts });

/** Everything that is known of a formula in the whole plane, or why nothing is. */
export function findingOf(text: string): Finding {
  const condition = settled(parse(text, true).condition);
  if (typeof condition === 'boolean') return { kind: 'none', why: 'flat' };
  const all = (condition.kind === 'and' ? condition.parts : [condition]).map(curveOf);
  const why = all.find((part) => typeof part === 'string');
  if (why) return { kind: 'none', why };
  const [one, other, ...more] = all as Curve[];
  if (other) {
    if (more.length || one.signs !== AT || other.signs !== AT) return { kind: 'none', why: 'joined' };
    const points = meeting(one.plane, other.plane);
    return points ? { kind: 'meeting', spots: points.map((point) => ({ ...point, kind: 'meeting', branches: 0 })), most: size(one.plane) * size(other.plane) } : { kind: 'shared' };
  }
  const { plane, signs } = one;
  const [across, down] = [shapeOf(plane, signs), shapeOf(turned(plane), signs)];
  const [facts, again] = [across, down].map(factsOf);
  if ((Object.keys(facts) as (keyof Facts)[]).some((fact) => facts[fact] !== again[fact])) throw new Error('Columns and rows do not agree on the shape of this curve.');
  // Every part once, or an edge would have the same sign on both sides of a part that counts twice. Where some of the branches are
  // no edge, it is those of such parts that are missing, and the two that are left change the sign.
  const { lines, rest } = plain(plane);
  const once = times([lines], rest);
  const isTip = ({ all: branches, isSingular }: Dot, { x, y }: Point, isAcross: boolean) => {
    const f = branches === 2 ? once : plane;
    return isSingular && (isAcross ? isTipAt(f, { x, y }) : isTipAt(turned(f), { x: y, y: x }));
  };
  const spots = across.dots.flatMap((dot): Spot[] => {
    const { name } = dot;
    if (!name) return [];
    // Where the curve is smooth it turns back in one way only, and rows find nothing here.
    const row = dot.isSingular ? down.dots.find((other) => other.name && isSame(other.name.x, name.y) && isSame(other.name.y, name.x)) : undefined;
    return [{ ...name, kind: kindOf(dot, row, (isAcross) => isTip(dot, name, isAcross)), branches: branchesAt(dot) }];
  });
  for (const { name, isSingular, left, right } of down.dots) if (name && !isSingular) spots.push({ x: name.y, y: name.x, kind: left < right ? 'lowest' : 'highest', branches: 2 });
  return { kind: 'shape', facts, spots, isEdge: signs !== AT, holds: (signs & signAt(plane)) > 0 };
}

const NAMES: Record<Kind, string> = {
  meeting: 'They meet',
  crossing: 'Branches meet',
  lone: 'A point alone',
  tip: 'It ends in a tip',
  through: 'Both slopes are zero',
  left: 'It turns at the left',
  right: 'It turns at the right',
  lowest: 'It turns at the bottom',
  highest: 'It turns at the top',
};
export const nameOf = ({ kind, branches }: Spot) => (kind === 'crossing' ? `${branches} branches meet` : NAMES[kind]);

const REASONS: Record<Why, string> = {
  other: 'This formula holds more than whole powers of x and y and their quotients, so only its picture can be settled.',
  high: `The powers in this formula add up to more than ${HIGHEST}, and that is as far as the whole plane is settled here.`,
  gaps: 'Here a division by zero takes points out of the curve, or out of the edge. That is settled by the picture alone.',
  joined: 'Where conditions are joined, the whole plane is settled only for equations with “or” between them, and for two of those with “and” in between.',
  flat: 'With both sides taken together neither x nor y is left where it matters, so there is no curve to speak of.',
};
/** Where a curve meets itself, ends in a tip and turns, as one sentence. At a point where it meets itself a branch may turn as well. */
function eventsOf(spots: readonly Spot[]): string {
  const count = (...kinds: Kind[]) => spots.filter(({ kind }) => kinds.includes(kind)).length;
  const [meets, tips, turns, through] = [count('crossing'), count('tip'), count('left', 'right', 'lowest', 'highest'), count('through')];
  const says = [
    meets ? `meets itself at ${many(meets, 'point')}` : 'never meets itself',
    tips ? `ends in a tip at ${many(tips, 'point')}` : '',
    turns ? `turns at ${meets || tips ? many(turns, 'other point') : many(turns, 'point')}` : meets || tips ? 'turns nowhere else' : 'never turns back',
  ].filter(Boolean);
  const all = `It ${says.slice(0, -1).join(', ')}${says.length > 1 ? ' and ' : ''}${says[says.length - 1]}, however far one goes.`;
  return through ? `${all} At ${many(through, 'point')} both slopes are zero, and still it runs on without a corner.` : all;
}

/** What was found, as a headline and what follows from it. Without a headline it is the reason why nothing is said. */
export function saysOf(finding: Finding): { answer: string; words: string } {
  if (finding.kind === 'none') return { answer: '', words: REASONS[finding.why] };
  if (finding.kind === 'shared') return { answer: 'They share a whole curve.', words: 'So they meet at more points than anyone could list.' };
  if (finding.kind === 'meeting') {
    const count = finding.spots.length;
    const words = `Two such curves can meet at ${many(finding.most, 'point')} at most. All of the plane was looked at, not only the window above.`;
    return { answer: count ? `They meet at ${many(count, 'point')}, and nowhere else.` : 'They never meet.', words };
  }
  const { pieces, closed, lone, parts } = finding.facts;
  if (!pieces && finding.isEdge) return { answer: `It is true ${finding.holds ? 'everywhere' : 'nowhere'}.`, words: 'So there is no edge anywhere in the plane.' };
  if (!pieces) return { answer: 'The curve has no point.', words: 'Nothing in all of the plane makes both sides the same.' };
  const it = finding.isEdge ? 'The edge' : 'The curve';
  const more = [closed && pieces > 1 ? `${closed === pieces ? 'all' : closed} of them closed` : '', lone && pieces > 1 ? `${lone === pieces ? 'each' : lone} of them a single point` : ''].filter(Boolean).join(' and ');
  const answer = pieces > 1 ? `${it} has ${pieces} pieces${more ? `, ${more}` : ''}.` : lone ? `${it} is a single point.` : `${it} is one piece${closed ? ', and it is closed' : ''}.`;
  const events = lone === pieces ? 'There is nothing else, however far one goes.' : eventsOf(finding.spots);
  return { answer, words: `${parts > 1 ? `It cuts the plane into ${parts} parts` : 'It cuts nothing off'}. ${events}` };
}

export function polyText(p: Poly, letter: string): string {
  let text = '';
  for (let i = degree(p); i >= 0; i--) {
    if (!p[i]) continue;
    const number = p[i] < 0n ? -p[i] : p[i];
    text += p[i] < 0n ? (text ? ' − ' : '−') : text ? ' + ' : '';
    text += `${number === 1n && i ? '' : number}${i ? letter : ''}${i > 1 ? superscript(i) : ''}`;
  }
  return text;
}

const fractionText = ({ over: up, under }: Fraction) => `${up < 0n ? '−' : ''}${up < 0n ? -up : up}${under > 1n ? `/${under}` : ''}`;
/** The largest number whose square divides n, for numbers that are soon gone through. */
function squareIn(n: bigint): bigint {
  let found = 1n;
  for (let by = 2n; by * by <= n && by < 1000n; by++) while (n % (by * by) === 0n) [n, found] = [n / (by * by), found * by];
  return found;
}
/** What a number is exactly: a fraction, something with a root, or a root of which polynomial. */
export function spelt(root: Root, letter: string): string {
  if (root.exact) return fractionText(root.exact);
  const [c, b, a] = root.poly;
  if (degree(root.poly) > 2) {
    const count = rootsOf(root.poly).length;
    return `${count > 1 ? `root ${root.index + 1} of ${count}` : 'the only root'} of ${polyText(root.poly, letter)}`;
  }
  const inside = b * b - 4n * a * c;
  const out = squareIn(inside);
  const all = [b, out, 2n * a].reduce(common, 0n);
  const [front, times, under] = [-b / all, out / all, (2n * a) / all];
  const first = `${times === 1n ? '' : times}√${inside / (out * out)}`;
  const above = front ? `${front < 0n ? '−' : ''}${front < 0n ? -front : front} ${root.index ? '+' : '−'} ${first}` : `${root.index ? '' : '−'}${first}`;
  return under === 1n ? above : `${front ? `(${above})` : above}/${under}`;
}

/** Whether a number is a fraction that needs no more digits than these. */
export const isWhole = ({ exact }: Root, places: number) => exact !== null && (places < 0 ? exact.under === 1n && exact.over % 10n ** BigInt(-places) === 0n : (exact.over * 10n ** BigInt(places)) % exact.under === 0n);
/** Its first digits, followed by dots unless these are all. */
export function shown(root: Root, places: number): string {
  const text = digits(root, places);
  return isWhole(root, places) ? text.replace(/\.?0+$/, places ? '' : '$&') : `${text}…`;
}
/** For a table: letters that a fraction may take up, digits behind the point, and how many of them beside a power of ten. */
const [ROOM, SHORT, SHORTER] = [9, 6, 3];
/** A number for a table: as a short fraction or by its first digits, with a power of ten if it is very large or very small. */
export function brief(root: Root): string {
  if (root.exact && fractionText(root.exact).length <= ROOM) return fractionText(root.exact);
  for (let places = SHORT; ; places *= 2) {
    const [whole, rest] = digits(root, places).replace('−', '').split('.');
    const power = whole === '0' ? -1 - rest.search(/[1-9]/) : whole.length - 1;
    if (whole === '0' && !power) continue;
    if (power > -5 && power < SHORT) return shown(root, SHORT);
    const more = SHORTER - power;
    const isAll = isWhole(root, more);
    const all = digits(root, Math.max(1, more)).replace('.', '').replace(/^(−?)0+/, '$1');
    const [sign, first] = all.startsWith('−') ? ['−', 1] : ['', 0];
    const size = `${all[first]}.${all.slice(first + 1, first + 1 + SHORTER)}`;
    return `${sign}${isAll ? size.replace(/\.?0+$/, '') : `${size}…`}·10${superscript(power)}`;
  }
}

/** Bits by which a place is known more closely than a pixel is wide. */
const CLOSER = 6;
/** A number as a fraction, right to a small part of a pixel. */
export function nearly(root: Root, frame: Pick<Frame, 'power'>): Fraction {
  narrow(root, CLOSER - frame.power);
  return lowOf(root);
}
/** Where a point lies in a window, in pixels from its upper left corner, or null if it is outside. */
export function placeIn(frame: Frame, { x, y }: Point): readonly [number, number] | null {
  const width = widthOf(frame);
  const thousandths = (value: Fraction, from: bigint) => {
    const { over: up, under } = over(value, width);
    return ((up - from * under) * 1000n) / under;
  };
  const [across, down] = [thousandths(nearly(x, frame), frame.column), -thousandths(nearly(y, frame), frame.row)];
  if (across < 0n || down < 0n || across > BigInt(frame.width) * 1000n || down > BigInt(frame.height) * 1000n) return null;
  return [Number(across) / 1000, Number(down) / 1000];
}
/** How exactly a window has to know a point that it is laid around, in bits behind the point, and how much wider than the points it is. */
const [ROUGHLY, WIDER] = [20, fraction(8n, 5n)];
/** A window with all of these points in it and some room around them, or null if they are too few to give it a size. */
export function roomFor(points: readonly Point[]): { x: Fraction; y: Fraction; span: Fraction } | null {
  if (!points.length) return null;
  const [x, y] = (['x', 'y'] as const).map((letter) => {
    const values = points.map((point) => nearly(point[letter], { power: -ROUGHLY })).sort(compare);
    const [least, most] = [values[0], values[values.length - 1]];
    return { middle: over(plus(least, most), fraction(2n)), size: minus(most, least) };
  });
  const span = product(compare(x.size, y.size) > 0 ? x.size : y.size, WIDER);
  return span.over > 0n ? { x: x.middle, y: y.middle, span } : null;
}
/** Points from left to right, and from bottom to top where they lie above each other. */
export const inOrder = (spots: readonly Spot[]) => [...spots].sort((a, b) => compare(lowOf(a.x), lowOf(b.x)) || compare(lowOf(a.y), lowOf(b.y)));
