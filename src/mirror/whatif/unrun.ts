/**
 * # Why a line did not run
 *
 * Of something that did not happen no run has anything to tell. But it can be told what it did not get past, which is found from the steps of the
 * program and from the ways that were taken. Here that is put into the words of the source: what was asked and what that came to, or what was thrown.
 *
 * Then a decision is not only named but tried. The test runs again with it turned round, and either the line runs now, or there is something else
 * that it does not get past, which is told as well.
 */

import type { Change } from '../machine/compile/guest.ts';
import type { FunctionCode, SourceFile } from '../machine/frame.ts';
import type { Span } from '../language/syntax.ts';
import { NUMBER_OF } from '../machine/steps.ts';
import { linesOf, type Spot } from '../trial/lines.ts';
import { Full } from '../trial/record.ts';
import { shown } from '../trial/shown.ts';
import { drive, type Choice, type Piece } from '../trial/trial.ts';
import { Ways } from './hurdle.ts';

/**
 * What a line did not get past. `uncalled`: nobody called the function that it is part of. `idle`: somebody did, but never asked it for a value.
 * `turned`: a decision went the other way. `empty`: there was nothing to go through in a loop. `calm`: nothing was thrown in a `try`. `thrown`:
 * something was thrown on the way there. `waits`: an answer never came. `unasked`: nobody asked for another value. `stopped`: the run was over by then.
 */
export type Obstacle = {
  kind: 'uncalled' | 'idle' | 'turned' | 'empty' | 'calm' | 'thrown' | 'waits' | 'unasked' | 'stopped';
  /** What was asked or done there. */
  spot: Spot;
  /** What that came to, or what was thrown. For a function its name. */
  text: string;
  /** How often that was asked, and whether it always came to this, and not only the last time. */
  times: number;
  isAlways: boolean;
};
export type Unrun = {
  /** Null if nobody can say. */
  obstacle: Obstacle | null;
  /** Whether the run is over, and will not come to it later. */
  isOver: boolean;
  /** How a decision can be turned round, if it can, whether the line runs then, and what it does not get past if not. */
  wish: { moment: number; text: string; isAlways: boolean } | null;
  isReached: boolean;
  next: Obstacle | null;
};

const { NOTE, CASE, STEP, START, UNPACK, TRY, IF_NONE, JUMP_IF, JUMP_UNLESS, AND, OR, CONSTANT, WALK, AWAIT } = NUMBER_OF;
/** These ask whether the value before them counts as true. */
const ASKS = new Set([JUMP_IF, JUMP_UNLESS, AND, OR]);
const LOOPS = new Set([STEP, UNPACK]);
/** With a decision turned round the run may take as many times as long, and some steps more. */
const LONGER = 2;
const SPARE = 1_000_000;

/** What each expression came to last, when it was told first and last, and how often in all. */
type Told = { first: number; last: number; times: number; text: string; isAlways: boolean };
type Company = { change?: Change & { isNow: () => boolean }; /** Nothing more is asked once this place was told. */ goal?: number; /** How many moments there are at most. */ until?: number };

/** `until`: how many moments the page has seen. What came later did not happen as far as it knows. */
export function createUnrun(pieces: ReadonlyMap<string, Piece>, choice: Choice, steps: number, until = Infinity, tell: (share: number) => void = () => {}) {
  const { path } = choice;
  const lines = linesOf(pieces.get(path)!.text);

  /** Goes through the run, and keeps what was told in the file and which ways it took. */
  function go(most: number, { change, goal, until = Infinity }: Company = {}) {
    let ways!: Ways;
    const told = new Map<number, Told>();
    let moment = 0;
    const outcome = drive(pieces, choice, most, (frame, place, value) => {
      if (frame.code.file.path !== path) return;
      if (moment === until) throw new Full('The page has seen no more');
      const text = shown(value);
      const known = told.get(place);
      if (!known) told.set(place, { first: moment, last: moment, times: 1, text, isAlways: true });
      else Object.assign(known, { last: moment, times: known.times + 1, text, isAlways: known.isAlways && known.text === text });
      moment += 1;
      if (place === goal) throw new Full('It was reached');
    }, { follow: (machine) => (ways = new Ways(machine, path)), change });
    ways.finish();
    return { ways, told, outcome };
  }
  type Run = ReturnType<typeof go>;
  const first = go(steps, { until });
  const file: SourceFile | undefined = first.ways.root?.file;
  const isOver = first.outcome.state !== 'going';

  /** Where the expressions of a line are told, the outermost function first. */
  function notesIn(code: FunctionCode, isMeant: (place: number) => boolean): { code: FunctionCode; step: number; place: number }[] {
    const found = [];
    for (let pc = 0; pc < code.words.length; pc += 2) if (code.words[pc] === NOTE && isMeant(code.words[pc + 1])) found.push({ code, step: pc / 2, place: code.words[pc + 1] });
    return found.length ? found : code.codes.flatMap((inner) => notesIn(inner, isMeant));
  }

  /** The expression that a decision asks about: what was told last before it. For a loop, what it goes through. */
  function askedAt({ words, places }: FunctionCode, fork: number): number | null {
    if (words[fork * 2] === CASE) {
      // All cases ask about the same value, which was told before the first of them.
      for (let at = fork - 1; at >= 0; at--) if (words[at * 2] === NOTE && places[at * 2] === places[fork * 2] && places[at * 2 + 1] === places[fork * 2 + 1]) return words[at * 2 + 1];
      return null;
    }
    let at = fork - 1;
    if (LOOPS.has(words[fork * 2])) while (at > 0 && words[(at + 1) * 2] !== WALK) at--;
    return words[at * 2] === NOTE ? words[at * 2 + 1] : null;
  }

  /** The expression that a step is part of: what would have been told next, if that is around it. */
  function spanOf({ words, places }: FunctionCode, step: number): Span {
    const own = { at: places[step * 2], end: places[step * 2 + 1] };
    let at = step * 2;
    while (at < words.length && words[at] !== NOTE) at += 2;
    const around = file!.spans[words[at + 1]];
    return around && around.at <= own.at && around.end >= own.end ? around : own;
  }

  /** What a step did not get past, in words, and for a decision its step and the way that it did not go. */
  function obstacleIn({ ways, told }: Run, code: FunctionCode, step: number): { obstacle: Obstacle; fork?: number; way?: number } | null {
    const once = { text: '', times: 1, isAlways: true };
    if (!ways.timesOf(code, 0)) return { obstacle: { ...once, kind: 'uncalled', spot: lines.spotOf(code.span), text: code.name } };
    const hurdle = ways.hurdleAt(code, step);
    if (!hurdle) return null;
    const kind = code.words[hurdle.step * 2];
    if (hurdle.kind === 'waits' && kind === START) return { obstacle: { ...once, kind: 'idle', spot: lines.spotOf(code.span), text: code.name } };
    if (hurdle.kind !== 'turned') return { obstacle: { ...once, kind: hurdle.kind === 'waits' && kind !== AWAIT ? 'unasked' : hurdle.kind, spot: lines.spotOf(spanOf(code, hurdle.step)), text: hurdle.text } };

    const { step: fork, way } = hurdle;
    const place = askedAt(code, fork);
    const { text, isAlways } = (place !== null && told.get(place)) || once;
    const turn = { spot: lines.spotOf(place === null ? { at: code.places[fork * 2], end: code.places[fork * 2 + 1] } : file!.spans[place]), text, isAlways, times: ways.timesOf(code, fork) };
    return { obstacle: { ...turn, kind: kind === TRY ? 'calm' : LOOPS.has(kind) && way === fork + 1 ? 'empty' : 'turned' }, fork, way };
  }

  /** What would have to stand there for the other way, in the words of the program. */
  function wishFor(code: FunctionCode, fork: number, way: number): string | null {
    const step = code.words[fork * 2];
    if (ASKS.has(step)) return '!it';
    if (step === IF_NONE) return way === fork + 1 ? 'undefined' : null;
    if (step !== CASE || way === fork + 1) return null;
    const [before, n] = [code.words[fork * 2 - 2], code.words[fork * 2 - 1]];
    const span = before === NOTE ? file!.spans[n] : { at: code.places[fork * 2 - 2], end: code.places[fork * 2 - 1] };
    return before === NOTE || before === CONSTANT ? file!.source.slice(span.at, span.end) : null;
  }

  /** Null if there is nothing in the line that comes to a value. */
  return (line: number): Unrun | null => {
    tell(1 / 3);
    const isMeant = (place: number) => lines.lineAt(file!.spans[place].at) === line;
    const note = first.ways.root && notesIn(first.ways.root, isMeant)[0];
    if (!note) return null;
    const { code, step, place } = note;
    const found = obstacleIn(first, code, step);
    const unrun: Unrun = { obstacle: found?.obstacle ?? null, isOver, wish: null, isReached: false, next: null };
    if (found?.obstacle.kind !== 'turned') return unrun;

    const asked = askedAt(code, found.fork!);
    const told = asked === null ? undefined : first.told.get(asked);
    const text = wishFor(code, found.fork!, found.way!);
    if (asked === null || !told || text === null) return unrun;
    let last: Run | null = null;
    // Once may be enough, the first time or the last. If it is not, then it is turned round each time.
    const turns = [...new Set([1, told.isAlways ? 1 : told.times]), null];
    for (const [i, turn] of turns.entries()) {
      let times = 0;
      const isNow = () => ++times === (turn ?? times);
      last = go(Math.min(steps, first.outcome.steps + SPARE) * LONGER, { change: { ...file!.spans[asked], place: asked, text, isNow }, goal: place });
      Object.assign(unrun, { wish: { moment: turn === null || turn === 1 ? told.first : told.last, text, isAlways: turn === null }, isReached: last.told.has(place) });
      if (unrun.isReached) return unrun;
      tell((1 + (2 * (i + 1)) / turns.length) / 3);
    }
    const then = notesIn(last!.ways.root!, (each) => each === place)[0];
    return { ...unrun, next: obstacleIn(last!, then.code, then.step)?.obstacle ?? null };
  };
}
