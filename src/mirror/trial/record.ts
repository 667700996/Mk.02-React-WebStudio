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
import { shown } from './shown.ts';

/** So many moments are kept. */
export const KEPT = 400_000;

export type LineNow = { line: number; text: string; /** Whether the call that computed it is still open. */ isOpen: boolean };
export type View = {
  moment: number;
  /** What was computed last: the line in which it begins, from which letter to which, as far as it stands in that line, and its words. */
  here: { line: number; from: number; to: number; code: string; text: string };
  /** Which time this line is done, and how often that happens in all. */
  time: number;
  times: number;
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

  const starts = [0];
  for (let at = source.indexOf('\n'); at >= 0; at = source.indexOf('\n', at + 1)) starts.push(at + 1);
  const lineAt = (at: number) => {
    let [low, high] = [0, starts.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (starts[middle] <= at) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  };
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
  const isAlone = Uint8Array.from(spans, ({ at }, i) => Number(source.slice(starts[lineOf[i] - 1], at).trim() === ''));

  function note(frame: Frame, place: number, value: Value) {
    counts[place]++;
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

  function hereAt(place: number, line: number, text: string): View['here'] {
    const { at, end } = spans[place];
    const from = at - starts[line - 1];
    const code = source.slice(at, Math.min(end, starts[line] ?? end)).trimEnd();
    return { line, from, to: from + code.length, code, text };
  }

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
      if (!known || isOpen) lines.set(line, { line, text: wordsAt(i), isOpen });
    }
    const place = places[moment];
    const line = lineOf[place];
    let [time, times] = [0, 0];
    for (let i = 0; i < length; i++) {
      if (lineOf[places[i]] !== line || !isStop(i)) continue;
      times++;
      if (i <= moment) time = times;
    }
    return { moment: moment + before, here: hereAt(place, line, wordsAt(moment)), time: Math.max(1, time), times: Math.max(1, times), lines: [...lines.values()] };
  }

  /** The next moment in that direction at which a line is done, or this line if one is given. Null if there is none. */
  function seek(from: number, way: 1 | -1, line?: number): number | null {
    for (let i = from - before + way; i >= 0 && i < length; i += way) if (isStop(i) && (line === undefined || lineOf[places[i]] === line)) return i + before;
    return null;
  }

  return {
    note,
    view,
    seek,
    /** From the first moment that is kept to the last. */
    get range() {
      return { from: before, to: before + length - 1 };
    },
    /** A good one to begin with: when the last of the lines that are reached at all was reached for the first time. */
    opening(): number {
      const met = new Set<number>();
      let last = 0;
      for (let i = 0; i < length; i++) {
        const line = lineOf[places[i]];
        if (met.has(line)) continue;
        met.add(line);
        last = i;
      }
      return length && isStop(last) ? last + before : (seek(last + before, 1) ?? last + before);
    },
    /** What a name in the code has come to last at a moment: the one in this line, from one letter to another. */
    valueOf(line: number, from: number, to: number, asked: number): string | null {
      const [at, end] = [starts[line - 1] + from, starts[line - 1] + to];
      // The name of a property stands for all before it as well, and one that is written to for what is written.
      let fitting = [...spans.keys()].filter((i) => spans[i].end === end);
      if (!fitting.length) fitting = [...spans.keys()].filter((i) => spans[i].at === at);
      const lengthOf = (i: number) => spans[i].end - spans[i].at;
      const shortest = fitting.reduce((best, i) => (best < 0 || lengthOf(i) < lengthOf(best) ? i : best), -1);
      for (let i = Math.min(length - 1, asked - before); i >= 0; i--) if (places[i] === shortest) return wordsAt(i);
      return null;
    },
    /** The lines that could have been run and never were. */
    missed(): number[] {
      const run = new Set<number>();
      counts.forEach((count, i) => count && run.add(lineOf[i]));
      return [...new Set(lineOf)].filter((line) => !run.has(line)).sort((a, b) => a - b);
    },
  };
}
export type Recorded = ReturnType<typeof createRecord>;
