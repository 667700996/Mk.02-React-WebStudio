/**
 * # What can be said of a pixel
 *
 * Three things can be proven about a place. **Nowhere**: the values that the terms can have there leave no room for the condition.
 * **Everywhere**: they leave no room for anything else. **Somewhere**: there is a point at which it holds, or two points between which it
 * has to.
 *
 * The last is how an equation is caught. If the left side is less than the right at one point and more at another, and between them both
 * have a value everywhere and never jump, then on the way from one to the other they are the same. A picture that only compares signs
 * forgets the second half of the sentence, and draws a line through every pole.
 *
 * If a pixel cannot be settled as a whole, it is cut in four, and those again. What is still open after that is said to be open.
 */

import { ABOVE, AT, BELOW } from '../formula/parse.ts';
import { turnsOn, wayAround } from './around.ts';
import { JUMPS, NOWHERE, PARTS, type Machine } from './machine.ts';
import { createScout } from './scout.ts';
import type { Question } from './tape.ts';

export const NOTHING = 0;
export const PART = 1;
export const ALL = 2;
export const OPEN = 3;

/** From left to right and from top to bottom, in parts of a pixel. */
export type Box = readonly [left: number, top: number, right: number, bottom: number];
export type Point = readonly [x: number, y: number];
export type Evidence =
  /** In none of these boxes it holds, or in all of them everywhere. Together they are the whole place. */
  | { kind: 'boxes'; boxes: readonly Box[] }
  | { kind: 'point'; point: Point }
  | { kind: 'between'; box: Box; points: readonly [Point, Point] }
  /** On the way round this box two equations tell that both hold somewhere in it. */
  | { kind: 'around'; box: Box }
  | { kind: 'open' };
/** A square of pixels, of which one thing is known. */
export type Block = { x: number; y: number; size: number; verdict: number; evidence: Evidence; /** There is a point, and there might be nothing else. */ perhapsAll?: true };

/** For each term the signs that it may have in a place. */
type Signs = readonly number[];
const ANY = BELOW | AT | ABOVE | NOWHERE;

export const never = (question: Question, signs: Signs): boolean => {
  if (question.kind === 'term') return !(signs[question.of] & question.signs);
  return question.kind === 'and' ? question.parts.some((part) => never(part, signs)) : question.parts.every((part) => never(part, signs));
};
export const always = (question: Question, signs: Signs): boolean => {
  if (question.kind === 'term') return !(signs[question.of] & ANY & ~question.signs);
  return question.kind === 'and' ? question.parts.every((part) => always(part, signs)) : question.parts.some((part) => always(part, signs));
};
/** If the condition has to hold somewhere on the way from one point of a box to another, the term that passes zero there, or else -1. */
export function crossing(question: Question, box: Signs, one: Signs, other: Signs): number {
  if (question.kind !== 'term') {
    const left = question.kind === 'or' ? question.parts : question.parts.filter((part) => !always(part, box));
    if (question.kind === 'and' && left.length !== 1) return -1;
    return left.map((part) => crossing(part, box, one, other)).find((of) => of >= 0) ?? -1;
  }
  const { of, signs } = question;
  const [a, b] = [one[of], other[of]];
  return signs === AT && !(box[of] & (NOWHERE | JUMPS)) && ((a === BELOW && b === ABOVE) || (a === ABOVE && b === BELOW)) ? of : -1;
}

/** The two equations that are left to hold at once in a place, or null if there are not just two that never jump. */
export function pairIn(question: Question, signs: Signs): readonly [number, number] | null {
  if (question.kind !== 'and') return null;
  const [one, other, ...more] = question.parts.filter((part) => !always(part, signs)).map((part) => (part.kind === 'term' && part.signs === AT && !(signs[part.of] & (NOWHERE | JUMPS)) ? part.of : -1));
  return other === undefined || more.length || one < 0 || other < 0 ? null : [one, other];
}

export type Settler = ReturnType<typeof createSettler>;

/** From this many pixels on it is not worth asking how the terms grow. */
const NEAR = 16;
/** Points at which a scout looks when he passes by, and for each box that a pixel was cut into before it is given up. */
const GLANCES = 12;
const TRIES = 70;
/** Squares around a point where two lines seem to cross, by half their width, and points on each edge of a pixel. */
const ROUNDS = [8192, 1024, 64, 4];
const EDGE = 16;

export function createSettler(machine: Machine) {
  const { question, asked, forks } = machine.tape;
  const scout = createScout(machine.tape, machine.frame);
  const signsHere = (): Signs => asked.map((_, term) => machine.signs(term));
  /** The signs in a box, and closer ones if those settle nothing. */
  function signsIn(box: Box, near = true): Signs {
    machine.look(...box);
    const open = (signs: Signs) => near && !never(question, signs) && !always(question, signs);
    if (open(signsHere())) machine.sharpen();
    if (forks.length && open(signsHere())) machine.fork();
    return signsHere();
  }
  const signsAt = ([x, y]: Point): Signs => {
    machine.look(x, y, x, y);
    return signsHere();
  };

  /** A square of pixels as a whole: nothing, all, or null if it has to be cut. */
  function whole(x: number, y: number, size: number): Block | null {
    const box = [x * PARTS, y * PARTS, (x + size) * PARTS, (y + size) * PARTS] as const;
    const signs = signsIn(box, size < NEAR);
    const verdict = never(question, signs) ? NOTHING : always(question, signs) ? ALL : null;
    return verdict === null ? null : { x, y, size, verdict, evidence: { kind: 'boxes', boxes: [box] } };
  }

  /** Two points that a scout has found in some boxes, if they prove that something lies between them in a larger one. */
  function joins(box: Box, signs: Signs, boxes: readonly Box[], tries: number): Evidence | null {
    const points = scout.apart(boxes, tries).find(([one, other]) => crossing(question, signs, signsAt(one), signsAt(other)) >= 0);
    return points ? { kind: 'between', box, points } : null;
  }
  /** The same where a pole or a jump lies in the box, but not between two points close to each other. */
  function joinsClose(box: Box): Evidence | null {
    for (const points of scout.close(box)) {
      const [[x, y], [u, v]] = points;
      const between: Box = [Math.min(x, u), Math.min(y, v), Math.max(x, u), Math.max(y, v)];
      if (crossing(question, signsIn(between), signsAt(points[0]), signsAt(points[1])) >= 0) return { kind: 'between', box: between, points };
    }
    return null;
  }

  /** Whether two equations both hold somewhere in a box, told from its edge. */
  function goesRound(box: Box): boolean {
    const pair = pairIn(question, signsIn(box));
    return pair !== null && turnsOn(wayAround(box).map((stretch) => {
      const signs = signsIn(stretch);
      return [signs[pair[0]], signs[pair[1]]] as const;
    })) !== 0;
  }
  /** A point of a pixel in which two equations hold at once: on one of its edges, or where a scout thinks that they cross. */
  function meets(start: Box, pair: readonly [number, number]): Evidence | null {
    const [left, top, right, bottom] = start;
    for (const edge of [[left, top, right, top], [left, bottom, right, bottom], [left, top, left, bottom], [right, top, right, bottom]] as const) {
      const signs = signsIn(edge);
      // Only if one of the two holds all along it, as with x = 1.
      if (never(question, signs) || pairIn(question, signs)) continue;
      const points = Array.from({ length: EDGE + 1 }, (_, i): Point => [edge[0] + ((edge[2] - edge[0]) * i) / EDGE, edge[1] + ((edge[3] - edge[1]) * i) / EDGE]);
      const next = points.findIndex((point, i) => i && crossing(question, signs, signsAt(points[i - 1]), signsAt(point)) >= 0);
      if (next > 0) return { kind: 'between', box: edge, points: [points[next - 1], points[next]] };
    }
    const place = scout.meets(start, pair);
    if (!place) return null;
    const [x, y] = place;
    const box = ROUNDS.map((by): Box => [x - by, y - by, x + by, y + by]).find((box) => box[0] >= left && box[1] >= top && box[2] <= right && box[3] <= bottom && goesRound(box));
    return box ? { kind: 'around', box } : null;
  }

  /** One pixel, with so many boxes to look into. */
  function pixel(x: number, y: number, budget: number): Block {
    const done = (verdict: number, evidence: Evidence): Block => ({ x, y, size: 1, verdict, evidence });
    const start: Box = [x * PARTS, y * PARTS, (x + 1) * PARTS, (y + 1) * PARTS];
    const seen = new Map<number, Signs>();
    const look = (point: Point) => {
      const key = (point[0] - start[0]) * (PARTS + 1) + point[1] - start[1];
      let signs = seen.get(key);
      if (!signs) seen.set(key, (signs = signsAt(point)));
      return signs;
    };
    const betweenSome = (box: Box, signs: Signs, points: readonly Point[]): Evidence | null => {
      for (let i = 0; i < points.length; i++) {
        for (let j = 0; j < i; j++) if (crossing(question, signs, look(points[i]), look(points[j])) >= 0) return { kind: 'between', box, points: [points[i], points[j]] };
      }
      return null;
    };
    const settled: Box[] = [];
    let holds: Point | null = null;
    let fails = false;
    const waiting: Box[] = [start];
    /** Gives up, unless a scout finds something in what is left. */
    const give = (left: Box[]) => {
      if (holds) return { ...done(PART, { kind: 'point', point: holds }), perhapsAll: true as const };
      const joined = joins(start, signsIn(start), left, TRIES * budget);
      return joined ? done(PART, joined) : done(OPEN, { kind: 'open' });
    };
    for (let next = 0; next < waiting.length; next++) {
      if (next >= budget) return give(waiting.slice(next));
      const box = waiting[next];
      const [left, top, right, bottom] = box;
      const points: Point[] = [[left, top], [right, bottom], [right, top], [left, bottom], [(left + right) >> 1, (top + bottom) >> 1]];
      let signs = signsIn(box, false);
      if (!always(question, signs) && !never(question, signs)) {
        const joined = next === 0 && (joins(box, signs, waiting, GLANCES) ?? (signs.some((sign) => sign & (NOWHERE | JUMPS)) ? joinsClose(box) : null));
        if (joined) return done(PART, joined);
        const pair = next === 0 && pairIn(question, signs);
        const met = pair && meets(start, pair);
        if (met) return done(PART, met);
        // Five points cost less than closer signs, and often they are enough.
        const between = betweenSome(box, signs, points);
        if (between) return done(PART, between);
        signs = signsIn(box);
      }
      const isAlways = always(question, signs);
      if (isAlways || never(question, signs)) {
        if (isAlways) holds ??= [left, top];
        else fails = true;
        if (holds && fails) return done(PART, { kind: 'point', point: holds });
        settled.push(box);
        continue;
      }
      const [middleX, middleY] = points[4];
      for (const point of points) {
        const at = look(point);
        if (always(question, at)) holds ??= point;
        else if (never(question, at)) fails = true;
      }
      if (holds && fails) return done(PART, { kind: 'point', point: holds });
      const between = betweenSome(box, signs, points);
      if (between) return done(PART, between);
      if (right - left > 1) waiting.push([left, top, middleX, middleY], [middleX, top, right, middleY], [left, middleY, middleX, bottom], [middleX, middleY, right, bottom]);
      else return give(waiting.slice(next));
    }
    return done(holds ? ALL : NOTHING, { kind: 'boxes', boxes: settled });
  }

  return { whole, pixel, signsIn, signsAt, goesRound };
}
