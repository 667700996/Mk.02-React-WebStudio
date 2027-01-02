/**
 * # What if it were another one?
 *
 * Somebody looks at a value of a run and asks what would be if it were another one. Nobody has to guess that. The same test runs again up to that
 * moment, something else takes the place of the value, and everything that follows comes as it must. Nothing else is different, neither the clock
 * nor chance. So whatever is not as it was is so because of the change.
 *
 * It takes a few runs. The first goes up to the moment, to see which expression it was and which time it was done. The next one is the run as it
 * was, written down from there on. The last is the changed one, which is held against it thing by thing.
 */

import { SourceError } from '../language/lexer.ts';
import type { Change } from '../machine/compile/guest.ts';
import type { Frame, SourceFile } from '../machine/frame.ts';
import { linesOf, type Spot } from '../trial/lines.ts';
import { createRecord, Full, type LineNow, type Recorded, type View } from '../trial/record.ts';
import { drive, type Choice, type Outcome, type Piece } from '../trial/trial.ts';
import { Beside, type Relation } from './beside.ts';
import { complaintOf } from './hurdle.ts';
import { Track } from './track.ts';

/** `text`: an expression that is to take the place of what was seen at a moment, which it may call `it`. */
export type Wish = { moment: number; text: string; /** Whether it takes its place each time, and not only this once. */ isAlways: boolean };
/** Why a wish cannot be granted. `at`: the letter of its text that is to blame. */
export type Refusal = { words: string; at: number };

/**
 * A line of the changed run. `was`: what stood there before, if that was something else. `isNew`: whether nothing did. `isInside`: whether it is
 * something else only further inside, where nobody can see it.
 */
export type LineThen = LineNow & { was: string | null; isNew: boolean; isInside: boolean };
export type ViewThen = Omit<View, 'lines'> & { lines: LineThen[]; /** Which of the differences this is, counted from 1. 0 if it is none. */ difference: number };
export type Instead = {
  /** The expression. */
  spot: Spot;
  outcome: Outcome;
  /** Whether the run as it was came to its end. */
  hadEnd: boolean;
  /** Whether both runs could be followed to their ends. If not, all that is said is about the part that was. */
  isWhole: boolean;
  /** Whether something very large passed for the same without having been looked at as a whole. */
  isHasty: boolean;
  /** The lines in which anything comes to something else, or does so only now: of this file, and how many of others. */
  lines: number[];
  files: [path: string, slug: string | null, lines: number][];
  /** Lines of this file that run only now, those of which something is only done less often, and those that do not run any more. */
  begun: number[];
  rarer: number[];
  gone: number[];
  /** At how many moments something is different. */
  differences: number;
  /** When the change was made, in the changed run. If what was put there threw something, then that is shown at the moment before it. */
  moment: number;
  /** Lines that could run and did not, and how many letters are needed beside each line, for both values if there are two. */
  missed: number[];
  longest: [line: number, letters: number][];
};

const NOTHING = 'undefined';
/** What is seen of a run in which nothing has come to a value yet. */
const NOWHERE = { moment: 0, time: 1, times: 1, isFirst: true, isLast: true, isLastTime: true, lines: [] };

/** What is written in place of Node.js is nobody's file. */
const WORLD = 'src/mirror/world/';
/** So much of the time before the change can be looked at. */
const BEFORE = 100_000;
/** With the values of all files it takes so many times as many steps at most. So it is with a changed run, which may need some more as well. */
const LONGER = 2;
const SPARE = 1_000_000;

/** Which places of which files something was said of. Each run reads the files anew, but they are the same. */
function createPlaces() {
  const files = new Map<string, { file: SourceFile; places: Set<number> }>();
  return {
    add(file: SourceFile, place: number) {
      let known = files.get(file.path);
      if (!known) files.set(file.path, (known = { file, places: new Set() }));
      known.places.add(place);
    },
    /** The lines in which they stand, by the path of the file. */
    lines() {
      const found = new Map<string, number[]>();
      for (const [path, { file: { source, spans }, places }] of files) {
        const { lineAt } = linesOf(source);
        found.set(path, [...new Set([...places].map((place) => lineAt(spans[place].at)))].sort((a, b) => a - b));
      }
      return found;
    },
  };
}

/** What was seen at a moment: where it stands in the text, and how often that had been worked out by then. */
type Seen = { at: number; end: number; place: number };
function find(pieces: ReadonlyMap<string, Piece>, choice: Choice, steps: number, moment: number): Seen | null {
  let [seen, found] = [0, null as Seen | null];
  drive(pieces, choice, steps, (frame, place) => {
    if (seen++ < moment) return;
    const { at, end } = frame.code.file.spans[place];
    found = { at, end, place };
    throw new Full('It was found');
  });
  return found;
}

/**
 * `time`: which time it is that the change could be made when it is made at a moment. `parted`: how many moments have passed when it is made for the
 * first time.
 */
type Time = { time: number; parted: number };
/** Null if nothing is given there then. */
function timeOf(pieces: ReadonlyMap<string, Piece>, choice: Choice, steps: number, moment: number, change: Change, isAlways: boolean): Time | null {
  let [seen, times, first] = [0, 0, 0];
  let isNext = false;
  let latest: Frame | null = null;
  let found: Time | null = null;
  const isNow = (frame: Frame) => {
    if (!times++) first = seen;
    latest = frame;
    if (!isNext) return false;
    found = { time: times, parted: isAlways ? first : seen };
    throw new Full('It was found');
  };
  drive(pieces, choice, steps, (frame) => {
    const isIt = seen++ === moment;
    if (isIt && !frame.code.guest!.isBefore) isNext = true;
    else if (isIt) {
      // What a variable gets is told when it has got it.
      if (latest === frame) found = { time: times, parted: isAlways ? first : moment };
      throw new Full('It was found');
    }
  }, { change: { ...change, isNow } });
  return found;
}

/** Keeps how each value of the changed run stands to the one that was. */
type Stand = { relation: Relation; was: number };

/** How much of the work is done when each of the runs is over. The last two are the long ones. */
const SHARES = [0.1, 0.2, 0.6];

/**
 * `until`: how many moments have been seen of a run that was not over by then. Nobody asks what came after. `tell` hears how much of the work is done,
 * from 0 to 1.
 */
export function createWhatIf(pieces: ReadonlyMap<string, Piece>, choice: Choice, steps: number, until = Infinity, tell: (share: number) => void = () => {}) {
  const { path } = choice;
  let record: Recorded | null = null;
  let before: Recorded | null = null;
  /** From the first moment that was compared, and the moments at which a line is done and not as it was. */
  let stands: Stand[] = [];
  let parted = 0;
  let stops: number[] = [];
  /** What was thrown instead of giving a value, where, and what had been there. */
  let thrown: { moment: number; /** All of it, as beside the code there is only room for what kind of thing it was. */ words: string; line: LineThen; spot: Spot } | null = null;

  const standOf = (moment: number): Stand => stands[moment - parted] ?? { relation: 'same', was: moment };
  const isDifferent = (moment: number) => {
    const { relation } = standOf(moment);
    return relation === 'other' || relation === 'only';
  };

  function ask({ moment, text, isAlways }: Wish): Instead | Refusal {
    const seen = find(pieces, choice, steps, moment);
    if (!seen) return { words: 'There is nothing at this moment', at: 0 };
    tell(SHARES[0]);
    const change: Change = { ...seen, text };
    let time: Time | null;
    try {
      time = timeOf(pieces, choice, steps, moment, change, isAlways);
    } catch (error) {
      if (error instanceof SourceError) return { words: error.reason, at: error.at };
      throw error;
    }
    if (!time) return { words: 'Nothing was given to it at that time', at: 0 };
    const first = isAlways ? 1 : time.time;
    tell(SHARES[1]);

    const ran = createPlaces();
    let [track, seenBefore, times] = [null as Track | null, 0, 0];
    ({ parted } = time);
    before = null;
    const was = drive(pieces, choice, steps * LONGER, (frame, place, value) => {
      const { file } = frame.code;
      const isHere = file.path === path;
      if (isHere && seenBefore === until) throw new Full('Nobody has seen more');
      if (isHere) {
        ran.add(file, place);
        // The value whose place is taken was told just before.
        before ??= createRecord(file.source, file.spans, Math.max(0, parted - 1));
        if (!before.isFull) before.note(frame, place, value);
      }
      track!.note(frame, place, value, isHere ? seenBefore++ : -1);
    }, { follow: (machine) => (track = new Track(machine)), change: { ...change, isNow: () => {
      if (++times === first) track!.start();
      return false;
    } } });
    const hadEnd = was.state !== 'going';
    const isKnown = hadEnd && !track!.isFull;
    tell(SHARES[2]);

    /** `met`: what was done while the run as it was could be followed. */
    const [different, missing, now, met] = [createPlaces(), createPlaces(), createPlaces(), createPlaces()];
    let other: Beside | null = null;
    let stand: Stand = { relation: 'same', was: -1 };
    let seenNow = 0;
    record = null;
    stands = [];
    times = 0;
    const from = Math.max(0, Math.min(moment, parted) - BEFORE);
    /** Who is working out what was put there, and what was thrown meanwhile. */
    let giving: Frame | null = null;
    let complaint = null as string | null;
    let givenAt: number | null = null;
    let isLost = false;
    const outcome = drive(pieces, choice, Math.min(steps, was.steps + SPARE) * LONGER, (frame, place, value) => {
      const { file } = frame.code;
      const isHere = file.path === path;
      other!.note(frame, place, value);
      if (isHere) {
        record ??= createRecord(file.source, file.spans, from);
        if (!record.isFull) record.note(frame, place, value);
      }
      if (times >= first && (stand.relation === 'other' || stand.relation === 'only')) different.add(file, place);
      const isKnownHere = stand.relation !== 'unknown';
      isLost ||= !isKnownHere;
      if (!isHere) return;
      now.add(file, place);
      if (isKnownHere) met.add(file, place);
      if (frame === giving && place === seen.place) {
        givenAt = seenNow;
        [giving, complaint] = [null, null];
      }
      if (times >= first) stands.push(stand);
      seenNow += 1;
    }, {
      follow: (machine) => (other = new Beside(machine, track!, isKnown, {
        value: (relation, at) => void (stand = { relation, was: at >= 0 ? track!.momentAt(at) : -1 }),
        missing: (at, code) => missing.add(code.file, code.words[track!.placeAt(at) + 1]),
        failed(error) {
          if (!giving) return;
          complaint = complaintOf(error);
          givenAt = Math.max(from, seenNow - 1);
        },
        caught({ call }) {
          if (!giving) return;
          // Whoever was called for it may catch something and still come to a value.
          if (call > giving.call) complaint = null;
          else giving = null;
        },
      })),
      change: { ...change, isNow: (frame) => {
        times += 1;
        if (times === first) other!.start(frame);
        if (times === first || times === time.time) [giving, complaint] = [frame, null];
        return isAlways || times === first;
      } },
    });
    const isWhole = isKnown && !isLost && outcome.state !== 'going';
    if (isWhole) other!.finish();

    const spot = linesOf(pieces.get(path)!.text).spotOf(seen);
    record ??= createRecord(before!.source, before!.spans);
    stops = record.stopsWhere(isDifferent);
    const all = different.lines();
    const at = givenAt ?? Math.max(from, parted - 1);
    thrown = null;
    if (complaint !== null) {
      const was = isAlways ? null : before!.textAt(moment);
      thrown = { moment: at, words: `threw ${complaint}`, spot, line: { line: spot.line, text: `threw ${complaint.split(':')[0]}`, moment: at, isOpen: true, was, isNew: false, isInside: false } };
      stops = [...new Set([...stops, at])].sort((a, b) => a - b);
      all.set(path, [...new Set([...(all.get(path) ?? []), spot.line])].sort((a, b) => a - b));
    }
    const lines = all.get(path) ?? [];
    const [linesBefore, linesNow, linesMet] = [ran, now, met].map((places) => places.lines().get(path) ?? []);
    // Between both there is a gap.
    const room = new Map(record.longest((each) => {
      const was = wasAt(each);
      return was === null ? 0 : was.length + 1 + (record!.textAt(each) ? 0 : NOTHING.length);
    }));
    if (thrown) room.set(spot.line, Math.max(room.get(spot.line) ?? 0, thrown.line.text.length + 1 + (thrown.line.was?.length ?? 0)));
    return {
      spot, outcome, hadEnd, isWhole, isHasty: other!.isHasty,
      lines,
      files: [...all].filter(([each]) => each !== path && !each.startsWith(WORLD)).map(([each, its]): Instead['files'][number] => [each, pieces.get(each)?.slug ?? null, its.length]).sort((a, b) => b[2] - a[2]),
      begun: linesMet.filter((line) => !linesBefore.includes(line)),
      rarer: (missing.lines().get(path) ?? []).filter((line) => linesNow.includes(line) && !lines.includes(line)),
      gone: isWhole ? linesBefore.filter((line) => !linesNow.includes(line) && !lines.includes(line)) : [],
      differences: stops.length,
      moment: at,
      missed: record.missed(),
      longest: [...room],
    };
  }
  /** What stood at a moment of the changed run before, if that was something else. */
  function wasAt(moment: number): string | null {
    const { relation, was } = standOf(moment);
    const text = relation === 'other' && was >= 0 ? before!.textAt(was) : null;
    return text === null || text === record!.textAt(moment) ? null : text || NOTHING;
  }

  function view(moment: number): ViewThen | null {
    const found = record?.view(moment) ?? (thrown && { ...NOWHERE, here: { ...thrown.spot, text: '' } });
    if (!found) return null;
    const lines = found.lines.map((each): LineThen => {
      const [was, { relation }] = [wasAt(each.moment), standOf(each.moment)];
      // A statement comes to nothing, and nobody has to be told that, unless it once came to something.
      return { ...each, text: each.text || (was === null ? '' : NOTHING), was, isNew: relation === 'only', isInside: relation === 'other' && was === null };
    });
    const difference = stops.indexOf(found.moment) + 1;
    if (found.moment === thrown?.moment) {
      const { spot, line, words } = thrown;
      return { ...found, here: { ...spot, text: words }, lines: [...lines.filter((each) => each.line !== line.line && each.moment !== line.moment), line], difference };
    }
    const here = { ...found.here, text: found.here.text || (wasAt(found.moment) === null ? '' : NOTHING) };
    return { ...found, here, lines, difference };
  }

  return {
    ask,
    view,
    /** The next moment at which something is not as it was. */
    nextDifference: (moment: number, way: 1 | -1) => (way > 0 ? stops.find((each) => each > moment) : stops.findLast((each) => each < moment)) ?? null,
    get record() {
      return record;
    },
  };
}
export type WhatIf = ReturnType<typeof createWhatIf>;
