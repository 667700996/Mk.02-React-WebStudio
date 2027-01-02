/**
 * # Asking a run why
 *
 * To know where a value is from, the run is gone through once more, this time with somebody who follows every step. That takes longer, so it
 * is only done when a question is asked, and it ends at the value that the question is about. Nothing has to be kept for it, since the same
 * test takes the same way every time. An event has the same number in each of these runs.
 *
 * Who follows knows events and not what they came to. So when it is settled which of them are to be told, the run is gone through up to there
 * again, to hear what they were at that time. By then the answer itself is known already, and can be shown.
 */

import type { Frame, Machine } from '../machine/frame.ts';
import { NUMBER_OF } from '../machine/steps.ts';
import { List, type Value } from '../machine/values.ts';
import { eachIn, isThing, markOf } from '../why/marks.ts';
import { allBehind, reasonsFor, type Cause, type Reasons } from '../why/reasons.ts';
import { shadowOf, Tracer } from '../why/tracer.ts';
import { KIND } from '../why/trail.ts';
import { linesOf, type Lines, type Spot } from './lines.ts';
import { Full } from './record.ts';
import { shown } from './shown.ts';
import { drive, type Choice, type Piece } from './trial.ts';

/** The value that was seen at a moment, or an event that an answer has told of. */
export type Question = { moment: number } | { id: number };
/**
 * An event, in words that can be read. `moment`: when it was seen, if it was in the file that is watched. `near`: the last thing that was seen
 * there before it happened, or the first of all.
 */
export type Reason = Spot & { id: number; /** Whoever asks about it asks about this one. */ way: number; path: string; slug: string | null; moment: number | null; near: number; /** How many more there are from the same place. */ alike: number; /** Whether it only did something, and came to nothing. */ isDeed: boolean };
export type Because = {
  /** The event that was asked about. */
  asked: number;
  root: Reason;
  isWritten: boolean;
  /** It is a parameter for which the call had nothing. */
  isLeftOut: boolean;
  through: Reason[];
  values: Reason[];
  places: Reason[];
  because: Reason[];
  call: Reason | null;
  more: number;
  /** The lines of the file that are behind it, and whether the value came through them. */
  lines: [line: number, isCame: boolean][];
  /** In how many lines of which other files something is behind it, the most first. */
  files: [path: string, lines: number][];
  /** How many events are behind it, and how many there were until then. */
  behind: number;
  total: number;
  /** Whether all of them are still known. */
  isWhole: boolean;
};

/** Who follows takes some steps of its own, and every file tells its values, so the same way is a little longer. */
const LONGER = 4;
/** Of so many events the values are kept, which is as many as are known. */
const ROOM = 2 ** 21;
/** So many events are listened to at once. */
const AHEAD = 300;
/** After so many values it is told how far the way has come. */
const OFTEN = 2 ** 15;
/** These ask about the value that lies on top, and take it away. */
const ASKING = new Set<number>([NUMBER_OF.JUMP_IF, NUMBER_OF.JUMP_UNLESS, NUMBER_OF.OR, NUMBER_OF.AND, NUMBER_OF.IF_NONE, NUMBER_OF.IF_MISSING, NUMBER_OF.CASE, NUMBER_OF.SKIP, NUMBER_OF.SKIP_CALL]);

/** These change something that is there already. */
const CHANGING = new Set<number>([NUMBER_OF.SET, NUMBER_OF.SET_AT, NUMBER_OF.DELETE, NUMBER_OF.DELETE_AT, NUMBER_OF.CALL, NUMBER_OF.CALL_LIST]);
const BY_CHANGE = new Set<number>([KIND.written, KIND.kept, KIND.fitted, KIND.changed]);
/** In so many things that lie in others it is looked for what has changed them. */
const DEEP = 200;

/** An object may be another by the time somebody wants to see it. Everything else stays what it was. */
const isLasting = (value: Value) => typeof value !== 'object' || value === null;

/** Keeps what the last events came to, as far as it can be kept. */
class Keeper extends Tracer {
  private readonly ids = new Int32Array(ROOM);
  private readonly values: Value[] = [];
  override step(frame: Frame, pc: number) {
    const { next } = this.trail;
    super.step(frame, pc);
    if (this.trail.next === next) return;
    const { top } = this.machine;
    const id = top ? this.top(top) : 0;
    if (id < next) return;
    const at = id & (ROOM - 1);
    const value = top!.stack[top!.stack.length - 1];
    this.ids[at] = isLasting(value) ? id : 0;
    this.values[at] = isLasting(value) ? value : undefined;
  }
  /** `tell` hears the value, if it was kept. Of a decision that is what it was about. */
  valueOf(id: number, tell: (value: Value) => void) {
    const event = this.trail.get(id);
    const of = event?.kind === KIND.decided && event.moment !== null ? event.from[0] : id;
    if (this.ids[of & (ROOM - 1)] === of) tell(this.values[of & (ROOM - 1)]);
  }
}

/** Hears on the way what some events came to, and ends at the last of them. `wanted` has the oldest first. */
class Listener extends Keeper {
  private readonly wanted: readonly number[];
  private readonly hear: (id: number, value: Value) => void;
  private at = 0;
  /** Objects and lists that are still being written out. They have come to something when somebody notes them. */
  private readonly unfinished = new Set<number>();
  private isOver = false;
  constructor(machine: Machine, wanted: readonly number[], hear: (id: number, value: Value) => void) {
    super(machine);
    this.wanted = wanted;
    this.hear = hear;
  }
  /** What a built-in function said that was asked on the way lies on no stack. */
  override comes(id: number, value: Value) {
    super.comes(id, value);
    if (this.wanted.includes(id)) this.hear(id, value);
  }
  override step(frame: Frame, pc: number) {
    const before = frame.stack.at(-1);
    const { length: height } = frame.stack;
    super.step(frame, pc);
    // One more step tells which expression the last one belongs to.
    if (this.isOver) throw new Full('Everything was heard');
    const top = this.top(frame);
    if (frame.words[pc] === NUMBER_OF.NOTE && this.unfinished.delete(top)) this.hear(top, before);
    while (this.at < this.wanted.length && this.wanted[this.at] < this.trail.next) this.tell(this.wanted[this.at++], frame, pc, before, height);
    this.isOver = this.at === this.wanted.length && !this.unfinished.size;
  }
  /** `before`: what lay on top, and `height` how many there were, when the step began. */
  private tell(id: number, frame: Frame, pc: number, before: Value, height: number) {
    const kind = this.trail.get(id)?.kind;
    // A call is over before anything comes of it.
    if (kind === KIND.called) return;
    if (kind === KIND.decided) {
      if (ASKING.has(frame.words[pc])) this.hear(id, before);
      // If nothing came, whatever goes through the things lies on top again.
      else if (frame.words[pc] === NUMBER_OF.STEP && shadowOf(frame).stack.length > height) this.hear(id, frame.stack.at(-1));
      return;
    }
    if (kind === KIND.caught) return this.hear(id, before);
    const isBegun = frame.words[pc] === NUMBER_OF.OBJECT || (frame.words[pc] === NUMBER_OF.LIST && frame.words[pc + 1] === 0 && frame.words[frame.pc] !== NUMBER_OF.NOTE);
    if (isBegun) return void this.unfinished.add(id);
    if (kind === KIND.returned) return this.hear(id, before);
    // What is given lies with whoever it was given to.
    for (const at of [frame, this.machine.top]) {
      const place = at ? (shadowOf(at)?.stack.indexOf(id) ?? -1) : -1;
      if (place >= 0 && place < at!.stack.length) return this.hear(id, at!.stack[place]);
    }
  }
}

/** `tell` hears from time to time how much of the way is done, from 0 to 1. */
export function createInquiry(pieces: ReadonlyMap<string, Piece>, choice: Choice, steps: number, tell: (share: number) => void = () => {}) {
  const { path } = choice;
  let tracer: Keeper | Listener | null = null;
  /** The event that was seen at each moment, as far as somebody followed, and the moments at which it was a thing. */
  let seen: number[] = [];
  /** How many events there were by then. */
  let reached: number[] = [];
  let atThings = new Set<number>();
  const texts = new Map<string, Lines>();
  const words = new Map<number, string>();
  /** Those that somebody has listened for. Not all of them came to something. */
  const heard = new Set<number>();
  /** The events that made something with something in it, and what had written that by then. */
  const things = new Map<number, readonly number[]>();

  /** For those that handed a value on: where that was worked out. */
  const origins = new Map<number, number>();
  const ways = new Map<number, number>();

  /** Follows the run until somebody has seen enough. `watch` hears of each moment of the file. */
  function follow(make: (machine: Machine) => Keeper | Listener, share: () => number, watch: (moment: number, value: Value) => void = () => {}) {
    seen = [];
    reached = [];
    atThings = new Set();
    let notes = 0;
    drive(pieces, choice, steps * LONGER, (frame, _, value) => {
      if (++notes % OFTEN === 0) tell(share());
      if (frame.code.file.path !== path) return;
      const id = tracer!.top(frame);
      const moment = seen.push(id) - 1;
      reached.push(tracer!.trail.next);
      const { noted } = shadowOf(frame);
      noted.moment = moment;
      // What stands in the text is seen where it is put to use, and everything else where it was worked out.
      if (noted.isHere || tracer!.trail.get(id)?.kind === KIND.spelled) tracer!.trail.see(id, moment);
      if (isThing(value)) atThings.add(moment);
      watch(moment, value);
    }, { follow: (machine) => (tracer = make(machine)) });
  }
  function isChange(id: number, base: number): boolean {
    const event = tracer!.trail.get(id);
    if (!event || !BY_CHANGE.has(event.kind) || event.place === tracer!.trail.placeOf(base)) return false;
    const found = tracer!.placeOf(event.place);
    return found !== null && CHANGING.has(found.code.words[found.step * 2]);
  }
  function partsOf(value: Value): number[] {
    const parts = new Set<number>();
    if (!isThing(value)) return [];
    eachIn(value, (id) => id && parts.add(id));
    // What is in there came with everything that was in it then. Only what was done to it since is not behind that.
    const things = new Set([value]);
    for (const thing of things) {
      if (thing !== value) eachIn(thing, (id) => id && isChange(id, markOf(thing).base) && parts.add(id));
      const inIt = [...(thing instanceof List ? thing.items : thing.values), ...(thing.inner instanceof Map ? thing.inner.values() : [])];
      for (const each of inIt) if (things.size < DEEP && isThing(each)) things.add(each);
    }
    return [...parts];
  }
  /** Hears what an event came to. */
  function keep(id: number, value: Value) {
    words.set(id, shown(value));
    if (isThing(value)) things.set(id, partsOf(value));
  }
  /** The event that is meant, and what wrote the things that are in it at that time. The run is only repeated if that is not known. */
  function find(question: Question): { id: number; parts: readonly number[] } {
    const isKnown = (id: number | undefined) => id !== undefined && tracer?.trail.get(id) != null;
    let parts: readonly number[] = [];
    if ('id' in question) {
      const { id } = question;
      const origin = origins.get(id) ?? id;
      if (!isKnown(id)) follow((machine) => new Listener(machine, [...new Set([origin, id])], keep), () => tracer!.trail.next / id);
      return { id, parts: things.get(origin) ?? [] };
    }
    const { moment: asked } = question;
    if (atThings.has(asked) || !isKnown(seen[asked])) {
      follow((machine) => new Keeper(machine), () => seen.length / asked, (moment, value) => {
        if (moment < asked) return;
        parts = partsOf(value);
        throw new Full('It was found');
      });
    }
    return { id: seen[asked], parts };
  }

  function linesIn(where: string): Lines {
    const lines = texts.get(where) ?? linesOf(pieces.get(where)?.text ?? '');
    texts.set(where, lines);
    return lines;
  }
  function nearest(id: number): number {
    let [low, high] = [0, reached.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (reached[middle] <= id) low = middle;
      else high = middle - 1;
    }
    return low;
  }
  /** What is told may be asked about next. */
  const remember = ({ root, values, places, because }: Reasons) => {
    for (const { id, way } of [root, ...values, ...places, ...because]) if (way !== id) {
      origins.set(way, id);
      ways.set(id, way);
    }
  };
  const reasonOf = ({ id, way, path: where, at, end, moment, alike, isDeed }: Cause): Reason => ({
    ...linesIn(where).spotOf({ at, end }), id, way, path: where, slug: pieces.get(where)?.slug ?? null, moment, near: moment ?? nearest(id), alike, isDeed,
  });

  const known = (ids: readonly number[]) => new Map(ids.flatMap((id) => (words.has(id) ? [[id, words.get(id)!] as const] : [])));

  return {
    /** Null if it cannot be said, as for what the machine itself has put there. */
    why(question: Question): Because | null {
      const { id: asked, parts } = find(question);
      const reasons = tracer && reasonsFor(tracer, asked, parts);
      if (!reasons) return null;
      remember(reasons);
      const { came, helped, places, isWhole } = allBehind(tracer!, asked, parts);
      const lit = new Map<string, Map<number, boolean>>();
      for (const [place, isCame] of places) {
        const { code, step } = tracer!.placeOf(place)!;
        const { path: where } = code.file;
        const known = lit.get(where) ?? new Map<number, boolean>();
        lit.set(where, known);
        const line = linesIn(where).lineAt(code.places[step * 2]);
        known.set(line, isCame || (known.get(line) ?? false));
      }
      const { isWritten, isLeftOut, more, call } = reasons;
      return {
        asked, isWritten, isLeftOut, more,
        root: reasonOf(reasons.root), call: call && reasonOf(call),
        through: reasons.through.map(reasonOf), values: reasons.values.map(reasonOf), places: reasons.places.map(reasonOf), because: reasons.because.map(reasonOf),
        lines: [...(lit.get(path) ?? [])].sort(([a], [b]) => a - b),
        files: [...lit].filter(([each]) => each !== path).map(([each, lines]): [string, number] => [each, lines.size]).sort(([, a], [, b]) => b - a),
        behind: came + helped, total: tracer!.trail.next - 1, isWhole,
      };
    },
    /** The same as far as it is known already, without going through the run. */
    wordsAtHand(ids: readonly number[]): Map<number, string> {
      for (const id of ids) if (!heard.has(id)) tracer?.valueOf(id, (value) => {
        heard.add(id);
        words.set(id, shown(value));
      });
      return known(ids);
    },
    /**
     * What these events came to, in a few words. Those that came to nothing are left out. If the run has to be gone through for it, it is
     * heard on the same way what those behind them came to, since one of these is asked about next.
     */
    wordsOf(ids: readonly number[]): Map<number, string> {
      this.wordsAtHand(ids);
      if (ids.some((id) => !heard.has(id))) {
        const wanted = new Set(ids);
        // What is added on the way is looked at as well.
        for (const id of wanted) {
          if (wanted.size > AHEAD) break;
          const next = tracer && reasonsFor(tracer, ways.get(id) ?? id, things.get(id));
          if (next) for (const each of [next.root, ...next.values, ...next.places, ...next.because]) wanted.add(each.id);
          if (next) remember(next);
        }
        this.wordsAtHand([...wanted]);
        const fresh = [...wanted].filter((id) => !heard.has(id)).sort((a, b) => a - b);
        for (const id of fresh) heard.add(id);
        drive(pieces, choice, steps * LONGER, () => {}, { follow: (machine) => new Listener(machine, fresh, keep) });
      }
      return known(ids);
    },
  };
}
export type Inquiry = ReturnType<typeof createInquiry>;
