/**
 * # What makes an edge
 *
 * Most of a picture changes little from one pixel to the next. Where it leaps, something in the
 * shader was decided one way here and the other way there. This finds out what, in three steps.
 *
 * **Close in.** The two pixels stand on either side. The way between them is halved again and again,
 * keeping the half with the greater change, until 32 bits can no longer tell the two places apart.
 * What changes steadily has shrunk to nothing by then. A leap is as large as before.
 *
 * **Compare.** Both sides are run and laid beside each other. All their numbers are now almost the
 * same, except where a number turns into a decision: a comparison, a `floor`, a `step`.
 *
 * **Flip it.** That a decision differs does not make it the cause. So one side is run again with the
 * other side's answer to the first one that differs, then to the next, until its colour is the
 * other's. Then each is taken back by itself, and only those that cannot be missed are the cause.
 */

import { invocationFor, type Moment } from '../shader/fragment.ts';
import { interpret, type Trace, type TraceNode } from '../shader/interpret.ts';
import { isComparison, type Fragment, type Type } from '../shader/ir.ts';
import { typeOf } from './annotate.ts';

/** Two pixels side by side, and how much their colours differ, from 0 to 1. */
export type Pair = { from: Place; to: Place; leap: number };
export type Place = readonly [x: number, y: number];

/** Which run of which expression: the third time that `gap < 0.001` was asked. */
export type Turn = { op: TraceNode['op']; start: number; end: number; before: number };
/** A decision, and what it came to on this side, if it was asked there at all, and on the other. */
export type Cause = Turn & { type: Type; here: readonly number[] | null; there: readonly number[] };

/** Made of plain values, so that it can come from a worker. */
export type Edge = {
  /** Where it is, to a fraction of a pixel, and pixels between the two sides that were compared at last. */
  place: Place;
  beyond: Place;
  apart: number;
  /** How far the colour changes from pixel to pixel, and between the two sides. */
  leap: number;
  left: number;
  /**
   * `steady`: it only changes fast. `unseen`: the GPU's picture leaps, and the interpreter's does not. `unknown`: flipping decisions did
   * not lead to the other side.
   */
  kind: 'found' | 'steady' | 'unseen' | 'unknown';
  causes: Cause[];
  /** Decisions that were flipped at most. */
  flipped: number;
};

/** The least difference that counts as an edge. Of 256 shades it is 26. */
export const LEAST = 0.1;
/** The same where somebody points at an edge: 5 shades, about the least that the eye makes out. */
export const FAINT = 0.02;
/** What is left of a leap when it was none, and what may be left when it has been explained. */
const SHRUNK = 1 / 8;
const CLOSE = 1 / 32;
const SHADE = 1 / 255;
/** Decisions flipped before it gives up. */
const MOST_FLIPS = 24;

const clamped = (v: number) => (v > 0 ? Math.min(v, 1) : 0);

/** The strongest leap in each field of a grid, so that they are spread over the picture, and none too near a stronger one. Rows go up. */
export function findPairs(colours: Float32Array, width: number, height: number, across: number, down: number, least = LEAST): Pair[] {
  const best: Array<{ at: number; step: number; leap: number } | undefined> = Array(across * down);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const cell = Math.floor((y * down) / height) * across + Math.floor((x * across) / width);
      for (const step of [x + 1 < width ? 1 : 0, y + 1 < height ? width : 0]) {
        let leap = 0;
        for (let k = 0; k < 3; k++) leap = Math.max(leap, Math.abs(clamped(colours[at * 4 + k]) - clamped(colours[(at + step) * 4 + k])));
        if (leap >= least && leap > (best[cell]?.leap ?? 0)) best[cell] = { at, step, leap };
      }
    }
  }
  const placeOf = (at: number): Place => [at % width, Math.floor(at / width)];
  const found = best.flatMap((one) => (one ? [{ from: placeOf(one.at), to: placeOf(one.at + one.step), leap: one.leap }] : []));
  const room = Math.min(width / across, height / down) / 2;
  const near = (a: Pair, b: Pair) => Math.hypot(a.from[0] - b.from[0], a.from[1] - b.from[1]) < room;
  const stronger = (a: Pair, b: Pair) => a.leap > b.leap || (a.leap === b.leap && found.indexOf(a) < found.indexOf(b));
  const kept: Pair[] = [];
  for (const pair of [...found].sort((a, b) => (stronger(a, b) ? -1 : 1))) if (!kept.some((other) => near(pair, other))) kept.push(pair);
  return found.filter((pair) => kept.includes(pair));
}

/** The strongest leap near a place, or null if there is none. */
export function findNear(colours: Float32Array, width: number, height: number, [x, y]: Place, radius: number): Pair | null {
  const [left, low] = [x, y].map((v) => Math.max(0, Math.floor(v - radius)));
  const [wide, high] = [Math.min(width, Math.ceil(x + radius)) - left, Math.min(height, Math.ceil(y + radius)) - low];
  if (wide < 1 || high < 1) return null;
  const part = new Float32Array(wide * high * 4);
  for (let row = 0; row < high; row++) part.set(colours.subarray(((low + row) * width + left) * 4, ((low + row) * width + left + wide) * 4), row * wide * 4);
  const [found] = findPairs(part, wide, high, 1, 1, FAINT);
  const move = ([a, b]: Place): Place => [a + left, b + low];
  return found ? { ...found, from: move(found.from), to: move(found.to) } : null;
}

type Turned = Map<TraceNode, Map<number, readonly number[]>>;
type Side = { place: Place; colour: number[]; trace: Trace<Fragment> };

/** Runs a shader at any place, also between pixels, with some of its decisions flipped. */
export function runAt(fragment: Fragment, moment: Moment, place: Place, turned?: Turned): Side {
  const { trace, outputs } = interpret(fragment, { ...invocationFor(fragment, moment, ...place), turned });
  return { place, colour: Object.values(outputs)[0].slice(0, 3).map(clamped), trace };
}

const between = (a: Side, b: Side) => Math.max(...a.colour.map((v, i) => Math.abs(v - b.colour[i])));

/** Whether two events are the same step of two runs. What an `if` leaves behind is made anew each time. */
const same = (a: TraceNode, b: TraceNode) => a === b || (a.op === b.op && a.start === b.start && a.end === b.end);

/** The event of a decision in a run, or −1 if the run never came to it. */
export function eventOf({ nodes }: Pick<Trace<Fragment>, 'nodes'>, { op, start, end, before }: Turn): number {
  let left = before;
  return nodes.findIndex((node) => node.op === op && node.start === start && node.end === end && left-- === 0);
}

/** Whether a number became a decision here, and another one on each side. */
function parts(here: Side['trace'], there: Side['trace'], event: number): boolean {
  const [a, b] = [here.values[event], there.values[event]];
  if (a.every((v, i) => Object.is(v, b[i]) || v === b[i])) return false;
  const node = here.nodes[event];
  const input = (trace: Side['trace'], i: number) => trace.values[trace.inputs[event][i]];
  /** Whether it went round: something that comes back to its beginning leaps by more than half of its way. */
  const round = (way: (i: number) => number) => a.some((v, i) => Math.abs(v - b[i]) > way(i) / 2);
  // No number any more, though what it was made of was one on both sides: past the end of a root.
  const broken = (trace: Side['trace']) => trace.values[event].some(Number.isNaN);
  if (broken(here) !== broken(there) && here.inputs[event].every((_, i) => input(here, i).some(Number.isNaN) === input(there, i).some(Number.isNaN))) return true;
  /** Whether it points the other way: past nought, or past infinity. */
  const reversed = () => a.reduce((sum, v, i) => sum + v * b[i], 0) < 0;
  switch (node.op) {
    case 'binary':
      return isComparison(node.operator) || (node.operator === '/' && input(here, 1).some((v, i) => Math.sign(v) !== Math.sign(input(there, 1)[i])));
    case 'convert': return node.of.type.scalar === 'f32' && node.type.scalar !== 'f32';
    case 'builtin': return node.name === 'floor' || node.name === 'step' || (node.name === 'fract' && round(() => 1));
    case 'library':
      if (node.name === 'mod') return round((i) => Math.abs(input(here, 1)[i] ?? input(here, 1)[0]));
      if (node.name === 'tan') return reversed() && round(() => 2);
      if (node.name === 'normalize' || node.name === 'faceforward') return reversed();
      return /^(?:sign|ceil|trunc|round|roundEven|isnan|isinf|pack.+)$/.test(node.name) || (node.name === 'atan' && round(() => 2 * Math.PI));
    default: return false;
  }
}

/** The first decision from `event` on that the two sides took differently, or −1 if they part without one. */
function parting(here: Side['trace'], there: Side['trace'], event: number): number {
  const most = Math.min(here.nodes.length, there.nodes.length);
  for (; event < most && same(here.nodes[event], there.nodes[event]); event++) if (parts(here, there, event)) return event;
  return -1;
}

/** One decision with the other side's answer. */
type Flip = { node: TraceNode; before: number; value: readonly number[]; nth: number };
function flipping(flips: Iterable<Flip>): Turned {
  const turned: Turned = new Map();
  for (const { node, before, value } of flips) turned.set(node, (turned.get(node) ?? new Map()).set(before, value));
  return turned;
}

export function tryEdge(fragment: Fragment, moment: Moment, { from, to, leap }: Pair): Edge {
  let [here, there] = [from, to].map((place) => runAt(fragment, moment, place));
  // The pair comes from the GPU's picture. Where the interpreter comes to other colours it can say nothing about it.
  const seen = between(here, there) > leap / 2;
  for (;;) {
    const middle: Place = [(here.place[0] + there.place[0]) / 2, (here.place[1] + there.place[1]) / 2];
    // The shader is told the place of a pixel's centre, in 32 bits: when that is one of the two, this is the end.
    const told = (place: Place) => place.map((v) => Math.fround(v + 0.5)).join();
    if (!seen || [here.place, there.place].some((place) => told(place) === told(middle))) break;
    const side = runAt(fragment, moment, middle);
    if (between(here, side) > between(side, there)) there = side;
    else here = side;
  }
  const left = between(here, there);
  const edge: Edge = { place: here.place, beyond: there.place, apart: Math.hypot(there.place[0] - here.place[0], there.place[1] - here.place[1]), leap, left, kind: 'unknown', causes: [], flipped: 0 };
  if (!seen) return { ...edge, kind: 'unseen' };
  if (left <= Math.max(SHRUNK * leap, 2 * SHADE)) return { ...edge, kind: 'steady' };

  // From one side it may take fewer than from the other: of two conditions that both must hold, one is enough to fail.
  for (const [a, b] of [[here, there], [there, here]]) {
    const arrives = (side: Side) => between(side, b) <= CLOSE * left + SHADE;
    const flips = new Set<Flip>();
    let side = a;
    for (let event = -1; !arrives(side) && flips.size < MOST_FLIPS;) {
      event = parting(side.trace, b.trace, event + 1);
      if (event < 0) break;
      const node = side.trace.nodes[event];
      const earlier = side.trace.nodes.slice(0, event).filter((other) => same(other, node));
      // What a macro stands for has one place in the text and is written out anew each time.
      flips.add({ node, before: earlier.filter((other) => other === node).length, nth: earlier.length, value: b.trace.values[event] });
      side = runAt(fragment, moment, a.place, flipping(flips));
    }
    if (!edge.causes.length) edge.flipped = Math.max(edge.flipped, flips.size);
    if (!arrives(side)) continue;
    if (flips.size > 1) {
      for (const flip of [...flips]) {
        flips.delete(flip);
        if (!arrives(runAt(fragment, moment, a.place, flipping(flips)))) flips.add(flip);
      }
    }
    const causes = [...flips].map(({ node, nth, value }): Cause => {
      const turn = { op: node.op, start: node.start, end: node.end, before: nth };
      const event = eventOf(a.trace, turn);
      return { ...turn, type: typeOf(node), here: event < 0 ? null : a.trace.values[event], there: value };
    }).sort((p, q) => p.start - q.start || p.before - q.before);
    if (!edge.causes.length || causes.length < edge.causes.length) Object.assign(edge, { place: a.place, beyond: b.place, kind: 'found', causes });
    if (causes.length === 1) break;
  }
  return edge;
}
