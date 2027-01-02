/**
 * # What happened in a file
 *
 * While a program runs, every expression of one of its files tells what it came to. Here this is written down: what was computed, by which
 * call, and the value in a few words, since an object may have changed by the time somebody looks. Then any moment can be shown again, with
 * the values that stood beside the code when it had come so far.
 *
 * A line may have been run by many calls. What the calls that are open at a moment have computed is true at that moment. What others left
 * behind is over, and is told apart.
 */

import type { Span } from '../language/syntax.ts';
import type { Frame } from '../machine/frame.ts';
import { Obj, type Value } from '../machine/values.ts';
import { linesOf, type Spot } from './lines.ts';
import { shown } from './shown.ts';

/** So many moments are kept. */
const KEPT = 400_000;
/** More than a file has lines. */
const LINES = 2 ** 20;

/** To find where to begin: so many moments are looked at, so many lines around them count, and so much counts what is more than a number. */
const LOOKED_AT = 16;
const NEAR = 14;
const RICH = 5;
/** A function at work says more about a file than the constants that it is made with. */
const INSIDE = 20;

export type LineNow = { line: number; text: string; /** When that was computed. */ moment: number; /** Whether the call that computed it is still open. */ isOpen: boolean };
export type View = {
  moment: number;
  /** What was computed last. */
  here: Spot & { text: string };
  /** Which time this line is done, and how often that happens in all. */
  time: number;
  times: number;
  /** Whether there is nothing before it, nothing after it, and no later time for its line, among what is kept. */
  isFirst: boolean;
  isLast: boolean;
  isLastTime: boolean;
  lines: LineNow[];
};

/** Is thrown into the program to end it, when there is no more room to write. */
export class Full extends Error {}

/** `spans` are the expressions of the file, and `before` counts the moments that are only let pass. */
export function createRecord(source: string, spans: readonly Span[], before = 0) {
  const places = new Int32Array(KEPT);
  const calls = new Int32Array(KEPT);
  const values: Value[] = [];
  /** Which call each of them was made from. */
  const callers = new Map<number, number>();
  const counts = new Uint32Array(spans.length);
  let seen = 0;
  let length = 0;
  /** How often each line was done before the first moment that is kept, and the last thing that was let pass. */
  const earlier = new Map<number, number>();
  let passed = { place: -1, call: -1 };
  /** The call that is the file itself, in which its constants are made. */
  let outermost = -1;

  const { lineAt, startOf, spotOf } = linesOf(source);
  const lineOf = Int32Array.from(spans, ({ at }) => lineAt(at));

  /** Whether an expression is part of no other that begins on the same line. Only with these a line has been done. */
  const isWhole = new Uint8Array(spans.length);
  {
    const inOrder = [...spans.keys()].sort((a, b) => spans[a].at - spans[b].at || spans[b].end - spans[a].end);
    let [line, end] = [0, 0];
    for (const i of inOrder) {
      if (lineOf[i] === line && spans[i].end <= end) continue;
      isWhole[i] = 1;
      [line, end] = [lineOf[i], spans[i].end];
    }
  }

  /** Whether it stands at the beginning of a line, and so for itself. What it comes to is of interest only if there is anything. */
  const isAlone = Uint8Array.from(spans, ({ at }, i) => Number(source.slice(startOf(lineOf[i]), at).trim() === ''));

  function note(frame: Frame, place: number, value: Value) {
    counts[place]++;
    if (outermost < 0 && frame.code.span.at === 0) outermost = frame.call;
    if (passed.place >= 0 && isWhole[passed.place] && !(passed.call === frame.call && lineOf[passed.place] === lineOf[place])) {
      const line = lineOf[passed.place];
      earlier.set(line, (earlier.get(line) ?? 0) + 1);
    }
    passed = seen < before ? { place, call: frame.call } : { place: -1, call: -1 };
    if (seen++ < before) return;
    if (length === KEPT) throw new Full('There is no more room');
    // The frames further down were there before this one, so whoever is known has callers that are known.
    for (let at: Frame | null = frame; at && !callers.has(at.call); at = at.caller) callers.set(at.call, at.caller?.call ?? -1);
    places[length] = place;
    calls[length] = frame.call;
    values.push(value instanceof Obj || (typeof value === 'string' && value.length > 60) ? shown(value) : typeof value === 'string' ? JSON.stringify(value) : value);
    length++;
  }
  /** Objects and texts are in words already. */
  const wordsAt = (i: number) => {
    const value = values[i];
    if (value === undefined && isAlone[places[i]]) return '';
    return typeof value === 'string' ? value : shown(value);
  };

  /** Whether a line is done with this. If the next thing belongs to the same line and call, it is not. */
  const isStop = (i: number) =>
    isWhole[places[i]] === 1 && !(i + 1 < length && calls[i + 1] === calls[i] && lineOf[places[i + 1]] === lineOf[places[i]]);

  function view(asked: number): View | null {
    if (!length) return null;
    const moment = Math.max(0, Math.min(length - 1, asked - before));
    const open = new Set<number>();
    for (let call = calls[moment]; call >= 0 && !open.has(call); call = callers.get(call) ?? -1) open.add(call);

    const lines = new Map<number, LineNow>();
    for (let i = moment; i >= 0; i--) {
      const line = lineOf[places[i]];
      const known = lines.get(line);
      if (known?.isOpen) continue;
      const isOpen = open.has(calls[i]);
      if (!known || isOpen) lines.set(line, { line, text: wordsAt(i), moment: i + before, isOpen });
    }
    const place = places[moment];
    const line = lineOf[place];
    const known = earlier.get(line) ?? 0;
    let [time, times] = [known, known];
    for (let i = 0; i < length; i++) {
      if (lineOf[places[i]] !== line || !isStop(i)) continue;
      times++;
      if (i <= moment) time = times;
    }
    const at = moment + before;
    const value = values[moment];
    return {
      moment: at,
      // A number beside the code may be rounded. Here it stands alone, and there is room for all of it.
      here: { ...spotOf(spans[place]), text: typeof value === 'number' && !Object.is(value, -0) ? String(value) : wordsAt(moment) },
      time: Math.max(1, time), times: Math.max(1, times),
      isFirst: seek(at, -1) === null, isLast: seek(at, 1) === null, isLastTime: seek(at, 1, line) === null,
      lines: [...lines.values()],
    };
  }

  /** The next moment in that direction at which a line is done, or this line if one is given. Null if there is none. */
  function seek(from: number, way: 1 | -1, line?: number): number | null {
    for (let i = from - before + way; i >= 0 && i < length; i += way) if (isStop(i) && (line === undefined || lineOf[places[i]] === line)) return i + before;
    return null;
  }

  /** The lines that could have been run and never were. */
  function missed(): number[] {
    const run = new Set<number>();
    counts.forEach((count, i) => count && run.add(lineOf[i]));
    return [...new Set(lineOf)].filter((line) => !run.has(line)).sort((a, b) => a - b);
  }

  return {
    source,
    spans,
    note,
    view,
    seek,
    /** Whether there is no more room in it. */
    get isFull() {
      return length === KEPT;
    },
    /** Null for what was not kept. */
    textAt: (moment: number) => (moment < before + length ? wordsAt(moment - before) : null),
    /** The moments at which a line is done and something in it was as it is asked for. If that is not so of all of the line, it is the moment of the part. */
    stopsWhere(isSo: (moment: number) => boolean): number[] {
      const found: number[] = [];
      /** For each call and line what was found in it and is not done. */
      const parts = new Map<number, number>();
      for (let i = 0; i < length; i++) {
        const key = calls[i] * LINES + lineOf[places[i]];
        if (isSo(i + before)) parts.set(key, i + before);
        if (!isStop(i) || !parts.has(key)) continue;
        found.push(parts.get(key)!);
        parts.delete(key);
      }
      // Some were never done, as something was thrown.
      return [...found, ...parts.values()].sort((a, b) => a - b);
    },
    /** From the first moment that is kept to the last. */
    get range() {
      return { from: before, to: before + length - 1 };
    },
    /**
     * A good one to begin with. The first times that lines are reached lie all over the program, so some of these are looked at, and the one
     * is taken where most is to be seen: a value with something in it, and many others of the same call close by.
     */
    opening(): number {
      const met = new Set<number>();
      const first: number[] = [];
      for (let i = 0; i < length; i++) {
        const line = lineOf[places[i]];
        if (met.has(line)) continue;
        met.add(line);
        const stop = isStop(i) ? i + before : seek(i + before, 1, line);
        if (stop !== null) first.push(stop);
      }
      let best = { at: before, worth: -Infinity };
      for (let i = 0; i < first.length; i += Math.ceil(first.length / LOOKED_AT)) {
        const { here, lines } = view(first[i])!;
        const near = lines.filter(({ line, isOpen, text }) => isOpen && text && Math.abs(line - here.line) <= NEAR).length;
        const worth = (here.text ? near : near - INSIDE) + (/[[{"]/.test(here.text) && here.to - here.from > 1 ? RICH : 0) + Math.min(RICH, (here.to - here.from) / 8) - (calls[first[i] - before] === outermost ? INSIDE : 0);
        if (worth > best.worth) best = { at: first[i], worth };
      }
      return best.at;
    },
    /** How many letters the longest value of each line has that stands beside it at some moment. `more`: how many stand there besides. */
    longest(more: (moment: number) => number = () => 0): [line: number, letters: number][] {
      const letters = new Map<number, number>();
      for (let i = 0; i < length; i++) {
        const line = lineOf[places[i]];
        letters.set(line, Math.max(letters.get(line) ?? 0, wordsAt(i).length + more(i + before)));
      }
      return [...letters].filter(([, count]) => count > 0);
    },
    /** What a name in the code has come to last at a moment: the one in this line, from one letter to another. */
    valueOf(line: number, from: number, to: number, asked: number): string | null {
      const [at, end] = [startOf(line)! + from, startOf(line)! + to];
      // The name of a property stands for all before it as well, and one that is written to for what is written.
      let fitting = [...spans.keys()].filter((i) => spans[i].end === end);
      if (!fitting.length) fitting = [...spans.keys()].filter((i) => spans[i].at === at);
      const lengthOf = (i: number) => spans[i].end - spans[i].at;
      const shortest = fitting.reduce((best, i) => (best < 0 || lengthOf(i) < lengthOf(best) ? i : best), -1);
      for (let i = Math.min(length - 1, asked - before); i >= 0; i--) if (places[i] === shortest) return wordsAt(i);
      return null;
    },
    missed,
    /** How much of the file was run, from 0 to 1. */
    share: () => 1 - missed().length / new Set(lineOf).size,
  };
}
export type Recorded = ReturnType<typeof createRecord>;
