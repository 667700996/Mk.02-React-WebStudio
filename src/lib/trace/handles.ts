/**
 * # Handles
 *
 * Whoever takes hold of an edge in the picture and pulls wants the edge to be where the hand is. Which
 * number in the text brings it there? This finds out by trying, as a person would, only faster.
 *
 * **Take hold.** The edge is closed in on to a fraction of a pixel, and with it the way in which it
 * can move at all: across itself. Where there is no edge, one shade is held instead.
 *
 * **Turn every number a little.** The shader is compiled anew for each, and the edge looked for again
 * along that way. Most numbers leave it where it was. Those that move it are its handles, and the one
 * that disturbs the rest of the picture least comes first.
 *
 * **Follow the hand.** The number is moved on until the edge lies under the hand, and never past the
 * first value that brings it there. Of all numbers within half a pixel the shortest is written.
 */

import { compileFragment, invocationFor, type Moment } from '../shader/fragment.ts';
import type { Trace, TraceNode } from '../shader/interpret.ts';
import { isComparison, type Fragment } from '../shader/ir.ts';
import { quicken, type Quick, type Watched } from '../shader/quick.ts';
import { findPairs, LEAST, runAt, tryEdge, type Edge, type Pair, type Place } from './edges.ts';
import { numbersIn, withNumber, type Literal } from './numbers.ts';

type Found = ReturnType<Quick>;
/** A text that differs from the one that was taken hold of in its numbers only, ready to be asked about any place. */
type Version = (place: Place) => Found;

export type Grip = {
  /** The text that was taken hold of, and what it was a picture of. */
  source: string;
  moment: Moment;
  /** Where it is, in pixels, and the way across it. */
  place: Place;
  across: Place;
  /** Whether it is an edge. Otherwise it is a shade. */
  sharp: boolean;
  /** The decision that makes the edge, if that is what it is told by. */
  watched: Watched | null;
  /** On which side of the held edge a place is, or how far past the held shade. Below 0 is one side. */
  tell: (found: Found) => number;
};

/** A number that moves what is held. */
export type Handle = {
  /** Which of the numbers in the text it is. */
  index: number;
  literal: Literal;
  /** Pixels across, for a change by 1. */
  speed: number;
  /** How much the rest of the picture changes while what is held moves a little, times the share of the numbers behind it that do. */
  disturbs: number;
};

export type Pulled = {
  source: string;
  literal: Literal;
  /** The way across it, where it is now. */
  across: Place;
  /** Where it is now: under the hand, if it has arrived. */
  place: Place;
  /** Pixels that are left between the hand and what it holds: across it if it has arrived. */
  off: number;
  /** How fast the number moves it here: it need not be as fast everywhere. */
  speed: number;
  /** False if no value was found that brings it all the way. */
  arrived: boolean;
};

/** A shade can be held if it changes by this much from pixel to pixel. */
const FAINT = 0.0008;
/** How far a number is turned to see what it moves: by this share, and at least by this much. */
const TURN = 0.01;
const LEAST_TURN = 0.002;
/** What counts as moved, in pixels, and how many of them the search goes through one by one. */
const MOVED = 0.05;
const CLOSE = 16;
/** How far a moved edge is looked for, and the way by which handles are compared: shares of the picture's width. */
const FAR = 1 / 8;
const TRIAL = 1 / 100;
/** Two thresholds closer than this share of the picture's width are the two sides of one soft rim. */
const RIM = 1 / 32;
/** What a number that is a mere convention counts as changing: this share of all that comes from the place of the pixel. */
const HOLLOW = 1 / 2;
/** Up to so many times the least change of the picture is as good as the least. */
const ALIKE = 2;
/** A handle keeps its word if it moves the edge by this share of the way that was foretold, at least, and by that much more at most. */
const KEPT = 0.6;
/** Handles that are compared, and the grid on which that is done. */
const MOST = 8;
const GRID = [8, 6] as const;
/** Values that are tried on the way to the hand, each this much further than the last. In all that is four times as far as
 * it should be: what is found further off is there by chance, and is not what was held. */
const TRIES = 4;
const FURTHER = 1.5;
/** How often the way to the hand is halved before it is given up. */
const HALVES = 5;
/** Pixels around a place in which the way across is looked for. */
const AROUND = 1.5;
/** A hand that goes less than this share of its way across the edge goes along it. */
const ALONG = 0.4;

const add = ([x, y]: Place, [a, b]: Place, by: number): Place => [x + a * by, y + b * by];

const far = ([x, y]: Place, [a, b]: Place) => Math.hypot(a - x, b - y);

const clamped = (v: number) => (v > 0 ? Math.min(v, 1) : 0);

/** A version of the text, or null if it is no shader any more: a loop may have lost its end. */
function versionOf({ source, moment, watched }: Pick<Grip, 'source' | 'moment' | 'watched'>, text: string): Version | null {
  let fragment: Fragment;
  try {
    fragment = compileFragment(text);
  } catch {
    return null;
  }
  const [before, now] = watched ? [numbersIn(source), numbersIn(text)] : [[], []];
  /** Where a place of the first text is in this one. */
  const at = (offset: number) => {
    const last = before.findLastIndex(({ end }) => end <= offset);
    if (last < 0) return offset;
    // A minus may have brought brackets with it.
    const opened = text[now[last].start - 1] === '(' && source[before[last].start - 1] !== '(';
    return offset + now[last].end + Number(opened) - before[last].end;
  };
  const run = quicken(fragment, watched ? { op: watched.op, start: at(watched.start), end: at(watched.end) } : undefined);
  return (place) => {
    const found = run(invocationFor(fragment, moment, ...place));
    return { ...found, colour: found.colour.slice(0, 3).map(clamped) };
  };
}

/** The way from the one side to the other, seen from a place on the border: straight across the line
 * between the two points at which a small circle around it changes sides. */
function acrossAt(version: Version, tell: Grip['tell'], place: Place): Place | null {
  const over = (turn: number) => tell(version(add(place, [Math.cos(turn), Math.sin(turn)], AROUND))) >= 0;
  const parts = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
  const sides = parts.map(over);
  const changes = parts.filter((_, i) => sides[i] !== sides[(i + 1) % 8]);
  if (changes.length !== 2) return null;
  const [into, out] = changes
    .map((turn) => {
      const side = sides[parts.indexOf(turn)];
      let [near, far] = [turn, turn + Math.PI / 4];
      for (let i = 0; i < 5; i++) {
        const middle = (near + far) / 2;
        if (over(middle) === side) near = middle;
        else far = middle;
      }
      return { side, turn: (near + far) / 2 };
    })
    .sort((a, b) => Number(a.side) - Number(b.side));
  const middle = (into.turn + (out.turn < into.turn ? out.turn + 2 * Math.PI : out.turn)) / 2;
  return [Math.cos(middle), Math.sin(middle)];
}

/** By the decision that makes the edge, if it is asked once and is all it takes. By the colours of both sides otherwise. */
function tellerOf(base: { source: string; moment: Moment }, { place, beyond, causes: [cause, more] }: Edge): Pick<Grip, 'watched' | 'tell'> {
  const watched = cause && !more ? { op: cause.op, start: cause.start, end: cause.end } : null;
  const [ours, theirs] = [place, beyond].map(versionOf({ ...base, watched }, base.source)!);
  const way = theirs.colour.map((v, i) => v - ours.colour[i]);
  const byColour = ({ colour }: Found) => colour.reduce((sum, v, i) => sum + (v - (ours.colour[i] + theirs.colour[i]) / 2) * way[i], 0);
  const part = ours.seen?.findIndex((v, i) => v !== theirs.seen?.[i]) ?? -1;
  // What comes back to its beginning says nothing about the side far from the edge.
  const plain = watched && part >= 0 && ours.times === 1 && theirs.times === 1 && watched.op !== 'library' && !/^fract\b/.test(base.source.slice(watched.start));
  const [low, high] = plain ? [ours.seen![part], theirs.seen![part]] : [NaN, NaN];
  if (!Number.isFinite(low + high)) return { watched: null, tell: byColour };
  return { watched, tell: (found) => (found.seen ? (found.seen[part] - (low + high) / 2) * (high - low) : byColour(found)) };
}

/** The nearest edge within reach, but not a faint one if there is a stronger one beside it. */
function nearestPair(colours: Float32Array, { width, height }: Moment, [x, y]: Place, reach: number): Pair | null {
  const pairs: Pair[] = [];
  const [left, right, low, high] = [x - reach, x + reach, y - reach, y + reach].map((v, i) => Math.round(Math.min(Math.max(v, 0), (i < 2 ? width : height) - 1)));
  for (let row = low; row <= high; row++) {
    for (let column = left; column <= right; column++) {
      for (const [a, b] of [[column + 1, row], [column, row + 1]]) {
        if (a > right || b > high) continue;
        const [from, to] = [(row * width + column) * 4, (b * width + a) * 4];
        const leap = Math.max(...[0, 1, 2].map((k) => Math.abs(clamped(colours[from + k]) - clamped(colours[to + k]))));
        if (leap >= LEAST) pairs.push({ from: [column, row], to: [a, b], leap });
      }
    }
  }
  const strongest = Math.max(...pairs.map(({ leap }) => leap));
  const away = ({ from, to }: Pair) => far([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], [x, y]);
  return pairs.reduce<Pair | null>((best, pair) => (pair.leap >= strongest / 2 && away(pair) <= reach && (!best || away(pair) < away(best)) ? pair : best), null);
}

/** Takes hold of what is at a place of a picture: the nearest edge, or else the shade itself. Null where all is alike. */
export function takeHold(source: string, moment: Moment, colours: Float32Array, hand: Place, reach: number): Grip | null {
  const pair = nearestPair(colours, moment, hand, reach);
  const edge = pair && tryEdge(compileFragment(source), moment, pair);
  if (edge && (edge.kind === 'found' || edge.kind === 'unknown')) {
    const teller = tellerOf({ source, moment }, edge);
    const across = acrossAt(versionOf({ source, moment, ...teller }, source)!, teller.tell, edge.place);
    if (across) return { source, moment, place: edge.place, across, sharp: true, ...teller };
  }
  // A soft rim is held where it is steepest: beside it, its shade would be that of all the rest.
  const place = edge?.kind === 'steady' ? edge.place : hand;
  const at = versionOf({ source, moment, watched: null }, source)!;
  const [left, right, below, above] = ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).map((way) => at(add(place, way, 1)).colour);
  const slopes = left.map((v, k): Place => [(right[k] - v) / 2, (above[k] - below[k]) / 2]);
  const steep = ([x, y]: Place) => Math.hypot(x, y);
  const part = slopes.reduce((best, slope, k) => (steep(slope) > steep(slopes[best]) ? k : best), 0);
  const slope = steep(slopes[part]);
  if (!(slope >= FAINT)) return null;
  const shade = at(place).colour[part];
  return { source, moment, place, across: [slopes[part][0] / slope, slopes[part][1] / slope], sharp: false, watched: null, tell: ({ colour }) => colour[part] - shade };
}

/**
 * How far across an edge has moved from a place, or null if it is not to be found any more. It is looked for on both sides at once, and
 * only the same way round: beyond it may be something else that looks like this side of it.
 */
function movedBy(tell: (way: number) => number, most: number): number | null {
  if (tell(-MOVED) < 0 && tell(MOVED) >= 0) return 0;
  const over = (way: number) => tell(way) >= 0;
  const here = over(0);
  const sides = [1, -1].map((way) => ({ way, last: here }));
  // Pixel by pixel at first, for what is held may be the rim of something thin.
  for (let near = 0, far = Math.min(1, most); far <= most; near = far, far = far < CLOSE ? far + 1 : far * FURTHER) {
    for (const side of sides) {
      const { way, last } = side;
      side.last = over(way * far);
      if (side.last === last || side.last !== way > 0) continue;
      let [from, to] = [near, far];
      for (let i = 0; i < 10; i++) {
        const middle = (from + to) / 2;
        if (over(way * middle) === last) from = middle;
        else to = middle;
      }
      return (way * (from + to)) / 2;
    }
  }
  return null;
}

const turnedBy = (grip: Grip, text: string, literal: Literal, by: number) => versionOf(grip, withNumber(text, literal, literal.value + by).source);
const travelOf = (grip: Grip, version: Version | null) => version && movedBy((way) => grip.tell(version(add(grip.place, grip.across, way))), FAR * grip.moment.width);

/** The numbers of a text that move what is held, and how fast. */
export function findMovers(grip: Grip, text: string): Handle[] {
  const numbers = numbersIn(text);
  const travelled = (by: number, index: number) => travelOf(grip, turnedBy(grip, text, numbers[index], by));
  return numbers.flatMap((literal, index): Handle[] => {
    const least = literal.whole ? 1 : Math.max(LEAST_TURN, TURN * Math.abs(literal.value));
    for (const by of literal.whole ? [1] : [least, least / 10]) {
      const on = travelled(by, index);
      if (on === 0) return [];
      const back = travelled(-by, index);
      // What jumps about, as a number inside a hash does, or moves it the same way up and down, is no handle.
      if (on === null || back === null || on * back >= 0 || Math.abs(on) > 3 * Math.abs(back) || Math.abs(back) > 3 * Math.abs(on)) continue;
      return [{ index, literal, speed: (on - back) / (2 * by), disturbs: 1 }];
    }
    return [];
  });
}

/** The share of all that is computed at a place which is another number in another version. */
function upsetBy(before: Trace<Fragment>, after: Trace<Fragment>): number {
  const most = Math.max(before.values.length, after.values.length);
  let same = 0;
  for (let i = 0; i < Math.min(before.values.length, after.values.length); i++) same += Number(before.values[i].every((v, k) => Object.is(v, after.values[i][k])));
  return 1 - same / most;
}

const decides = (node: TraceNode) => (node.op === 'binary' && isComparison(node.operator)) || (node.op === 'builtin' && (node.name === 'step' || node.name === 'smoothstep'));

/**
 * A threshold may be a convention and no size: the nought that a distance is compared with, or one of two that lie close around it. It is
 * told by the first decision that the number has a part in: it changes what is compared with, and not what is compared, which comes from
 * the place of the pixel. Then this gives the share of all that is computed here which what is compared rests on. It is 0 otherwise.
 */
function behindConvention({ nodes, values, inputs }: Trace<Fragment>, after: Trace<Fragment>, speed: number, width: number): number {
  const changed = (event: number) => values[event].some((v, k) => !Object.is(v, after.values[event]?.[k]));
  const first = nodes.findIndex((node, event) => decides(node) && inputs[event].some(changed));
  if (first < 0) return 0;
  const placed: boolean[] = [];
  for (let event = 0; event < first; event++) {
    const node = nodes[event];
    placed.push((node.op === 'read' && node.variable.space === 'input') || inputs[event].some((from) => placed[from]));
  }
  const compared = inputs[first].filter((from) => placed[from]);
  const [low, high = low] = inputs[first].filter((from) => !placed[from]).map((from) => values[from]);
  if (!low || compared.some(changed) || low.some((v, k) => v * high[k] > 0 || Math.abs(high[k] - v) * Math.abs(speed) > RIM * width)) return 0;
  const behind = new Set(compared);
  for (const event of behind) for (const from of inputs[event]) if (placed[from]) behind.add(from);
  return behind.size / nodes.length;
}

/**
 * The best of them, those first that leave the rest alone: the rest of the picture, and the rest of what is computed here. A radius comes
 * before the size of the whole plane, though both may move the edge. A threshold upsets the least of all, for it comes last. If it is a
 * mere convention, that is no merit: a number behind the distance says more.
 */
export function compareHandles(grip: Grip, text: string, movers: Handle[], colours: Float32Array): Handle[] {
  const { moment } = grip;
  const pairs = findPairs(colours, moment.width, moment.height, ...GRID);
  const places = [
    ...pairs.flatMap(({ from, to }) => [from, to]),
    ...Array.from({ length: GRID[0] * GRID[1] }, (_, i): Place => [Math.floor(((i % GRID[0]) + 0.5) * (moment.width / GRID[0])), Math.floor((Math.floor(i / GRID[0]) + 0.5) * (moment.height / GRID[1]))]),
  ];
  const picture = (version: Version) => places.map((place) => version(place).colour);
  const before = picture(versionOf(grip, text)!);
  const traceOf = (source: string) => runAt(compileFragment(source), moment, grip.place).trace;
  const run = traceOf(text);
  // The less a number has to change for the same way, the more of a handle it is.
  const effort = ({ speed, literal: { value } }: Handle) => 1 / Math.abs(speed) / Math.max(Math.abs(value), 0.1);
  const trial = TRIAL * moment.width;
  const tried = [...movers]
    .sort((a, b) => effort(a) - effort(b))
    .slice(0, MOST)
    .flatMap((handle) => {
      const { source } = withNumber(text, handle.literal, handle.literal.value + (handle.literal.whole ? Math.sign(handle.speed) : trial / handle.speed));
      const version = versionOf(grip, source);
      const way = travelOf(grip, version);
      // What moved it at first may let go of it, or throw it far away.
      if (!version || !way || (!handle.literal.whole && Math.abs(way / trial - 1) > KEPT)) return [];
      const change = picture(version).reduce((sum, colour, i) => sum + Math.max(...colour.map((v, k) => Math.abs(v - before[i][k]))), 0) / places.length;
      const after = traceOf(source);
      const behind = behindConvention(run, after, handle.speed, moment.width);
      return [{ handle, change, upset: upsetBy(run, after) + HOLLOW * behind, hollow: behind > 0 }];
    });
  const least = Math.min(...tried.map(({ change, hollow }) => (hollow && !tried.every((one) => one.hollow) ? Infinity : change)));
  return tried.map(({ handle, change, upset }) => ({ ...handle, disturbs: Math.max(change, ALIKE * least) * upset })).sort((a, b) => a.disturbs - b.disturbs);
}

/** Moves a number until what is held lies at a place, or within `slack` pixels of it, if that makes the number shorter. */
function pullAtOnce(grip: Grip, text: string, { index, speed }: Pick<Handle, 'index' | 'speed'>, to: Place, slack: number): Pulled {
  const literal = numbersIn(text)[index];
  const write = (value: number) => withNumber(text, literal, value);
  const versionWith = (value: number) => versionOf(grip, write(value).source);
  const past = (version: Version | null) => version && grip.tell(version(to)) >= 0;
  const stay: Pulled = { source: text, literal, across: grip.across, off: far(grip.place, to), place: grip.place, speed, arrived: false };

  /** How far the hand has gone across it. */
  const [x, y] = [to[0] - grip.place[0], to[1] - grip.place[1]];
  const ahead = x * grip.across[0] + y * grip.across[1];
  const way = Math.abs(ahead);

  /** The two values, next to each other, between which the edge passes the hand. */
  function passing(near: number, far: number, behind: boolean): [number, number] {
    while (Math.abs(far - near) * (literal.whole ? 0.75 : Math.abs(speed) * 12) > 1) {
      const middle = literal.whole ? Math.round((near + far) / 2) : (near + far) / 2;
      if (middle === near || middle === far) break;
      if (past(versionWith(middle)) === behind) near = middle;
      else far = middle;
    }
    return [far, near];
  }

  /** The shortest number that holds the edge under the hand, if it is the same edge that has come there, the same way round. */
  function settle([value, other]: [number, number]): Pulled | null {
    const across = literal.whole ? grip.across : acrossAt(versionWith(value)!, grip.tell, to);
    if (!across || across[0] * grip.across[0] + across[1] * grip.across[1] <= 0) return null;
    const found: Pulled[] = [];
    const shorter = literal.whole ? [value, other] : Array.from({ length: 9 }, (_, digits) => Number(value.toPrecision(digits + 1)));
    for (const each of shorter) {
      const version = versionWith(each);
      if (!literal.whole) {
        // Right behind the hand is the one side, right before it the other, and an edge is still an edge.
        const [before, after] = [-slack, slack].map((by) => version?.(add(to, across, by)));
        if (!before || !after || grip.tell(before) >= 0 || grip.tell(after) < 0) continue;
        if (grip.sharp && !before.colour.some((v, k) => Math.abs(v - after.colour[k]) >= LEAST / 2)) continue;
      }
      const off = version && movedBy((way) => grip.tell(version(add(to, across, way))), literal.whole ? FAR * grip.moment.width : 2 * slack);
      if (off === null) continue;
      found.push({ ...write(each), across, place: to, off: Math.abs(off), speed: way < 4 * slack || value === literal.value ? speed : ahead / (value - literal.value), arrived: true });
      if (!literal.whole) break;
    }
    return found.sort((a, b) => a.off - b.off)[0] ?? null;
  }

  let behind = past(versionWith(literal.value))!;
  // The hand has gone on and is not past it? Then it has come over another edge, and this one is lost.
  // Within the slack that says nothing, for the edge need not lie right under the hand.
  if (way > slack && way > ALONG * Math.hypot(x, y) && ahead > 0 !== behind) return stay;
  const direction = Math.sign(speed) * (behind ? 1 : -1);
  let step = Math.max(way, 0.5) / 2 / Math.abs(speed);
  for (let i = 0, near = literal.value; i < TRIES; i++, step *= FURTHER) {
    const far = near + direction * (literal.whole ? Math.max(1, Math.round(step)) : step);
    const found = far < 0 && /u/i.test(literal.suffix) ? null : past(versionWith(far));
    if (found === null) break;
    if (found !== behind) {
      const settled = settle(passing(near, far, behind));
      if (settled) return settled;
      behind = found;
    }
    near = far;
  }
  return stay;
}

/**
 * The same, and in two halves if it cannot be done at once: a quick hand may have come over a thin line and out on its other side. If the
 * hand asks too much, it goes as far as it can.
 */
export function pull(grip: Grip, text: string, handle: Pick<Handle, 'index' | 'speed'>, to: Place, slack: number, halves = HALVES): Pulled {
  const whole = pullAtOnce(grip, text, handle, to, slack);
  if (whole.arrived || !halves) return whole;
  const middle: Place = [(grip.place[0] + to[0]) / 2, (grip.place[1] + to[1]) / 2];
  const { source, across, place, speed, arrived } = pull(grip, text, handle, middle, slack, halves - 1);
  if (!arrived) return { ...whole, source, across, place, speed, off: far(place, to), literal: numbersIn(source)[handle.index] };
  return pull({ ...grip, place, across }, source, { index: handle.index, speed }, to, slack, halves - 1);
}
