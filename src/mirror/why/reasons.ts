/**
 * # Why a value is what it is
 *
 * What came from what is known event by event, and there are far too many to read. Most of them only hand a value on: a variable is given
 * something, a function returns it, somebody takes it out of a list. Whoever asks wants to be led to where it was worked out. So these are
 * passed by, and what is told is the nearest place where something happened to the value, the values that went into it there, what said
 * where to look for them, and the decision without which none of it would have been done.
 *
 * Each of these is an event as well, so the same question can be asked about it. At the same time everything is gathered that is behind the
 * value at all, however far back.
 */

import type { Span } from '../language/syntax.ts';
import type { SourceFile } from '../machine/frame.ts';
import { NUMBER_OF } from '../machine/steps.ts';
import type { Ledger } from './ledger.ts';
import { DECIDES, KIND, type Event, type Trail } from './trail.ts';

/**
 * An event, and where in which file it happened. `way`: the one that handed its value on to where it was used. Whoever asks about that hears
 * of the same value, and also why it is this one that came there.
 */
export type Cause = { id: number; way: number; path: string; at: number; end: number; moment: number | null; /** How many more there are from the same place. */ alike: number; /** Whether it only did something, and came to nothing. */ isDeed: boolean };
/** Lines of a file, and whether a value came through there or something was only decided there. */
export type Lit = Map<string, { came: Set<number>; helped: Set<number> }>;
export type Reasons = {
  /** What was asked about, where it was worked out. */
  root: Cause;
  /** Whether it is a parameter for which the call had nothing. */
  isLeftOut: boolean;
  /** Whether it was not worked out at all, but stands there in the text. */
  isWritten: boolean;
  /** Where it came through on the way from there. */
  through: Cause[];
  /** What it was made from. */
  values: Cause[];
  /** What said where to look. */
  places: Cause[];
  /** The decisions that led here, the nearest first, and the call that it happened in. */
  because: Cause[];
  call: Cause | null;
  /** How many of each there are that are not told. */
  more: number;
};
/** How many events are behind it, and where they happened, as places that the tracer can tell. */
export type Behind = { came: number; helped: number; places: Map<number, boolean>; isWhole: boolean };

/** So many causes are told at most, and so many from the same place. A sum of a long list has more. */
const USUAL = { told: 12, alike: 3, decisions: 2 };

/** With a decision it is the value that was asked about. */
const HANDS_ON = new Set<number>([KIND.decided, KIND.kept, KIND.chosen, KIND.given, KIND.returned, KIND.written, KIND.read, KIND.found, KIND.thrown, KIND.caught]);

const MAKES = new Set<number>([NUMBER_OF.NEW, NUMBER_OF.NEW_LIST]);
/** What a built-in function did beside giving an answer stands at its name as well. */
const BY_CALL = new Set<number>([KIND.changed, KIND.kept, KIND.taken, KIND.fitted, KIND.asked, KIND.found]);

/** The event before this one that had the same value already, if this one only handed it on. */
export function handedFrom(trail: Trail, { kind, from }: Event): Event | null {
  const before = HANDS_ON.has(kind) && from.length === 1 ? trail.get(from[0]) : null;
  return before && before.kind !== KIND.taken && before.kind !== KIND.fitted && before.kind !== KIND.changed ? before : null;
}

/** A step that calls stands at the name of what it calls. The expression around it begins there too, or with `new`, and is the shortest that goes on. */
function wholeCall({ spans, source }: SourceFile, at: number, end: number, isNew: boolean): Span {
  const around = spans.filter((span) => span.end > end && (isNew ? span.at < at && source.startsWith('new', span.at) : span.at === at));
  return around.reduce((shortest, span) => (span.end - span.at < shortest.end - shortest.at ? span : shortest), around[0] ?? { at, end });
}

const isInside = (one: Cause, other: Cause) => one.path === other.path && one.at >= other.at && one.end <= other.end;

/** `parts`: what wrote each thing that is in the value, if it is one that has something in it. `most`: how much is told. */
export function reasonsFor(tracer: Ledger, asked: number, parts: readonly number[] = [], most = USUAL): Reasons | null {
  const { trail } = tracer;
  const causeOf = ({ id, kind, place, moment, from }: Event): Cause | null => {
    if (kind === KIND.caught) {
      const thrown = trail.get(from[0]);
      const cause = thrown && causeOf(thrown);
      return cause && { ...cause, id, way: id };
    }
    const found = tracer.placeOf(place);
    if (!found) return null;
    const { code, step } = found;
    const [at, until] = [code.places[step * 2], code.places[step * 2 + 1]];
    const isNew = MAKES.has(code.words[step * 2]);
    // The step stands at the class that this one is made from, for that may turn out to be none.
    const own = code.words[step * 2] === NUMBER_OF.CLASS ? code.codes[code.words[step * 2 + 1]].span : null;
    const isCall = isNew || kind === KIND.called || kind === KIND.failed || (BY_CALL.has(kind) && code.file.source[until] === '(');
    const span = own ?? (isCall ? wholeCall(code.file, at, until, isNew && !code.file.source.startsWith('new', at)) : { at, end: until });
    return { id, way: id, path: code.file.path, at: span.at, end: span.end, moment, alike: 0, isDeed: kind === KIND.changed };
  };
  /** Goes back to where a value was worked out. `pass` hears of everyone who only handed it on. */
  const originOf = (id: number, pass?: (event: Event) => void): Event | null => {
    for (let event = trail.get(id); event; ) {
      const before = handedFrom(trail, event);
      if (!before) return event;
      pass?.(event);
      event = before;
    }
    return null;
  };

  const passed: Event[] = [];
  const root = originOf(asked, (event) => passed.push(event));
  const rootCause = root && causeOf(root);
  if (!root || !rootCause) return null;

  /** That a function has ended without saying anything is nothing that one could look at. */
  const isSilent = ({ kind, place }: Event) => {
    const found = kind === KIND.spelled && tracer.placeOf(place);
    return found && found.code.words[found.step * 2] === NUMBER_OF.UNDEFINED;
  };
  /** A text with values in it is put together in several steps, and only the last of them has come to all of it. */
  const isBetween = (event: Event) => event.kind === KIND.made && !event.isSeen && event.place !== root.place && own.has(placeOf(causeOf(event)!));
  const placeOf = ({ path, at, end }: Cause) => `${path} ${at} ${end}`;
  /** Where the value itself was. Whoever reads of it knows these expressions already. */
  const own = new Set([rootCause, ...passed.map(causeOf)].map((cause) => cause && placeOf(cause)));
  /** Somebody had enough of what a generator gives, so it was ended where it waited. That was decided by whoever goes through it. */
  const isLeaving = ({ kind, from }: Event) => kind === KIND.caught && trail.get(from[0])?.kind === KIND.gathered;
  /** One that was made before a `finally`, and is in charge again after it. */
  const isAgain = ({ kind, from }: Event) => kind === KIND.decided && from.length === 1 && DECIDES.has(trail.get(from[0])?.kind ?? -1);
  /** Behind a decision that says nothing by itself stands the one before: a loop has come to its end because nothing in it has led out. */
  const beforeIt = (event: Event): number => {
    if (isLeaving(event)) return trail.get(trail.get(event.from[0])!.from[0])?.under ?? 0;
    if (isAgain(event)) return event.from[0];
    const found = event.kind === KIND.decided && tracer.placeOf(event.place);
    const hasEnded = found && found.code.words[found.step * 2] === NUMBER_OF.STEP && !trail.get(event.id + 1)?.by.includes(event.id);
    // If that is only the time before, it says no more than this one.
    return hasEnded && trail.get(event.under)?.place !== event.place ? event.under : 0;
  };
  // Around all decisions in a function is the call of it.
  let call = trail.get(root.under);
  while (call && DECIDES.has(call.kind)) call = trail.get(call.under);
  const told = new Set([String(root.id)]);
  let more = 0;
  /** What said where to look for something that went into the value. */
  const ways: number[] = [];
  const decidedFor = ({ kind, under, by }: Event) => [under, ...(kind === KIND.chosen ? by : [])].filter((id) => DECIDES.has(trail.get(id)?.kind ?? -1));
  /** Each event once, where it came from, and no more than one can read. */
  function gather(ids: readonly number[], { origin = true, isWay = false } = {}): Cause[] {
    const causes: Cause[] = [];
    const alike = new Map<string, Cause[]>();
    // The next one is at the end. There may be as many behind each other as a built-in function has asked for something.
    const waiting = ids.map((id) => ({ id, isPart: false })).reverse();
    while (waiting.length) {
      const { id, isPart } = waiting.pop()!;
      const onTheWay: Event[] = [];
      const event = origin ? originOf(id, (each) => onTheWay.push(each)) : trail.get(id);
      // Whether there was anything to take is told as a decision.
      // The same value may have come here on two ways, each for its own reasons.
      const signs = event && new Set(onTheWay.flatMap((each) => [...(each.kind === KIND.chosen ? [] : each.by.map((by) => originOf(by)?.id)), ...decidedFor(each)]));
      signs?.delete(event!.under);
      const sign = event && [event.id, ...signs!].join();
      if (!event || told.has(sign!) || (isWay && (DECIDES.has(event.kind) || isSilent(event)))) continue;
      told.add(sign!);
      // What a built-in function does on the way is no event that anybody would know, and neither is all that is in an object.
      const isOnTheWay = !event.place || event.id === call?.id || event.kind === KIND.gathered || event.kind === KIND.taken || isBetween(event) || ((event.kind === KIND.asked || event.kind === KIND.fitted) && !event.isSeen);
      if (origin && (isOnTheWay || (event.kind === KIND.changed && own.has(placeOf(causeOf(event)!))))) {
        if (!isWay) ways.push(...event.by);
        const next = isWay ? [...event.by, ...event.from] : event.from;
        for (let i = next.length - 1; i >= 0; i--) waiting.push({ id: next[i], isPart: isPart || event.kind === KIND.taken });
        continue;
      }
      if (!origin) {
        const before = beforeIt(event);
        if (DECIDES.has(trail.get(before)?.kind ?? -1)) waiting.push({ id: before, isPart });
        if (isLeaving(event) || isAgain(event)) continue;
      }
      const cause = causeOf(event);
      if (!cause) continue;
      // That something said twice where to look is told once.
      const twin = isWay && most === USUAL ? causes.find((each) => each.id === event.id) : undefined;
      if (twin) {
        twin.alike++;
        continue;
      }
      // Whoever reads the expression sees it there, unless it was decided in there that it is this one.
      if (origin && event.kind === KIND.spelled && !signs!.size && event.under === root!.under && isInside(cause, rootCause!)) continue;
      // A list may have its things from one that was only made on the way to it. That is told when somebody asks about the list.
      if (isPart && causes.some((other) => isInside(cause, other))) continue;
      const place = placeOf(cause);
      const same = alike.get(place) ?? [];
      alike.set(place, same);
      // Of what is decided again and again the last time is told, and the one that led to the value itself.
      if (!origin && same.length === most.decisions) {
        same[0].alike++;
        causes[causes.indexOf(same[1])] = cause;
        same[1] = cause;
      } else if (same.length === most.alike) same[most.alike - 1].alike++;
      else if (causes.length === most.told) more++;
      else {
        const from = signs!.size ? { ...cause, way: id } : cause;
        causes.push(from);
        same.push(from);
      }
    }
    return causes;
  }

  const values = gather([...root.from, ...parts]);
  const places = gather([...root.by, ...passed.flatMap(({ kind, by }) => (kind === KIND.chosen ? [] : by)), ...ways], { isWay: true });
  // If one of several decisions could have changed a variable, they stand beside the last of them.
  const because = [...passed, root].flatMap(decidedFor);
  return {
    root: rootCause,
    isLeftOut: root.kind === KIND.given && !root.from.length,
    isWritten: root.kind === KIND.spelled,
    through: passed.map(causeOf).filter((cause) => cause !== null),
    values, places,
    because: gather(because, { origin: false }),
    call: call?.place ? causeOf(call) : null,
    more,
  };
}

/** Everything that is behind an event, back to the beginning or to where nothing is known any more. */
export function allBehind(tracer: Ledger, asked: number, parts: readonly number[] = []): Behind {
  const { trail } = tracer;
  const first = trail.oldest;
  // Something may have been put into it later than it was made.
  const last = Math.max(asked, ...parts);
  /** 1 for what only helped, 2 for what the value came through. */
  const marks = new Uint8Array(Math.max(1, last - first + 1));
  const places = new Map<number, boolean>();
  const counts = { came: 0, helped: 0 };
  let isWhole = true;
  /** Goes on from everything that has a mark of this kind, newest first. Whatever an event comes from is older than itself. */
  const sweep = (mark: 1 | 2) => {
    for (let id = last; id >= first; id--) {
      const known = marks[id - first];
      if (!known || (mark === 2 && known !== 2)) continue;
      const give = (to: number, as: 1 | 2) => {
        if (to < first) isWhole = false;
        else if (marks[to - first] < as) marks[to - first] = as;
      };
      trail.each(id, (to, isWay) => {
        if (mark === 1) give(to, 1);
        else if (!isWay) give(to, 2);
      });
      if (mark === 2) continue;
      const under = trail.underOf(id);
      if (under) give(under, 1);
      counts[known === 2 ? 'came' : 'helped']++;
      const place = trail.placeOf(id);
      if (place && !places.get(place)) places.set(place, known === 2);
    }
  };
  for (const id of [asked, ...parts]) if (id >= first) marks[id - first] = 2;
  sweep(2);
  sweep(1);
  return { ...counts, places, isWhole };
}
