/**
 * What would be if a value were another one. The machine puts something else in its place while the program runs. Another engine gets the same
 * program with the change written into its text, and has to tell the same.
 *
 * Then the two runs of the machine are laid side by side. Which parts of them belong together is said a second time by comparing them as trees,
 * from the definition: two things are the same if they are the same step in the same place of the same branch of the same call.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { parse } from '../../src/mirror/language/parse.ts';
import { eachChild, type Node } from '../../src/mirror/language/syntax.ts';
import type { Change } from '../../src/mirror/machine/compile/guest.ts';
import { compileModule } from '../../src/mirror/machine/compile/module.ts';
import { OutOfSteps, type Frame } from '../../src/mirror/machine/frame.ts';
import { pledgeOf, type Pledge } from '../../src/mirror/machine/jobs.ts';
import { Row } from '../../src/mirror/machine/builtins/memory.ts';
import { isProxy } from '../../src/mirror/machine/builtins/proxies.ts';
import { Accessor, Func, isCallable, List, Obj, type Value } from '../../src/mirror/machine/values.ts';
import { Beside, type Relation } from '../../src/mirror/whatif/beside.ts';
import { Course, MARK, type Lane, type Mark } from '../../src/mirror/whatif/course.ts';
import { Track } from '../../src/mirror/whatif/track.ts';
import { inHost, inMachine, TOOLS } from '../support/engines.ts';
import { forAll, gen, type Gen, type Random } from '../support/property.ts';
import { PROGRAMS } from './cornerPrograms.ts';
import { wholePrograms } from './wholePrograms.ts';

const STEPS = 200_000;
/** What is put in the place of a value, whatever that was. */
const INSTEAD = ['it', '!it', '0', '7', '"x"', 'undefined', '[it, 1]', '[...[it]]', '(() => it)()', '(() => { throw it; })()', '(it => it)(3)', 'typeof it', 'it && { a: it }'];
/** These can stand in brackets wherever they stand, and mean the same. */
const PLAIN = new Set(['BinaryExpression', 'LogicalExpression', 'ConditionalExpression', 'CallExpression', 'NewExpression', 'ArrayExpression', 'ObjectExpression', 'TemplateLiteral']);

/** The values of a program that can be exchanged in its text as well. */
function placesIn(text: string): Change[] {
  const found = new Set<string>();
  const visit = (node: Node) => {
    const isCounted = node.type === 'UpdateExpression' && !node.prefix && node.argument.type === 'Identifier';
    if ((PLAIN.has(node.type) || isCounted) && node.at >= TOOLS.length) found.add(`${node.at} ${node.end}`);
    // What is called in the middle of a chain may not be called at all.
    if (node.type === 'ChainExpression' || node.type === 'ClassDeclaration' || node.type === 'ClassExpression') return;
    eachChild(node, visit);
  };
  visit(parse(text).program);
  return compileModule('main', text, true).file.spans.flatMap(({ at, end }, place) => (found.has(`${at} ${end}`) ? [{ at, end, place, text: '' }] : []));
}
/** The same, written into the text. Behind what every program has before it. */
const inText = (text: string, { at, end, text: instead }: Change, time: number) => {
  const part = text.slice(at - TOOLS.length, end - TOOLS.length);
  const swapped = (part: string) => `swap(${part}, (it) => (${instead}))`;
  // What `n++` tells was there before, so the variable has to be that other value first.
  const counted = /^(\w+)(\+\+|--)$/.exec(part);
  return `let times = 0; const numeric = (x) => x++; const swap = (was, make) => (++times === ${time} || ${time} === 0 ? make(was) : was);
${text.slice(0, at - TOOLS.length)}${counted ? `(${counted[1]} = ${swapped(`numeric(${counted[1]})`)}, ${part})` : swapped(part)}${text.slice(end - TOOLS.length)}`;
};

type Case = { text: string; change: Change; /** Which time it is that the value is another. 0: every time. */ time: number };
const casesOf = (programs: Gen<string>): Gen<Case | null> => (random: Random) => {
  const text = programs(random);
  const places = placesIn(TOOLS + text);
  if (!places.length) return null;
  const change = { ...gen.pick(places)(random), text: gen.pick(INSTEAD)(random) };
  return { text, change, time: gen.int(0, 3)(random) };
};
const corners = gen.pick(Object.values(PROGRAMS));

/** Runs a program of its own, and says when something else takes the place of the value. */
const turnedAt = (time: number, start: (frame: Frame) => void = () => {}, isReal = true) => {
  let times = 0;
  return (frame: Frame) => {
    times += 1;
    if (times === Math.max(1, time)) start(frame);
    return isReal && (time === 0 || times === time);
  };
};

const said = ({ text, change, time }: Case) => `${change.text} for «${(TOOLS + text).slice(change.at, change.end)}», time ${time}\n${text}`;

/** There is so much to compare that the words for a mistake are only made when there is one. */
const agree = (ours: unknown, theirs: unknown, words: () => string) => ours === theirs || assert.equal(ours, theirs, words());

/** What happened in a lane. A group is what one decision ruled over. */
type Item = { key: string; /** Where a decision led. */ to: number; group: Item[] | null; lane: number; note: number };
/** Writes down a whole run as trees, one for each lane. */
class Scribe extends Course {
  readonly trees = new Map<number, Item[]>([[0, []]]);
  readonly codes = new Map<number, string>();
  /** The way from the whole lane to the group that is open. */
  private readonly open = new Map<number, Item[][]>();
  private readonly broken: Pledge[] = [];
  notes = 0;
  /** The last note in each lane. For those of a guest it is the one of the value whose place was taken. */
  private readonly last = new Map<number, number>();
  readonly guests = new Map<number, number>();
  parted = { notes: Infinity, lanes: Infinity };

  private listAt(lane: Lane, depth: number): Item[] {
    const lists = this.open.get(lane.id) ?? [this.trees.get(lane.id)!];
    this.open.set(lane.id, lists);
    lists.length = Math.min(lists.length, depth + 1);
    while (lists.length <= depth) {
      const group: Item[] = [];
      lists.at(-1)!.push({ key: 'group', to: 0, group, lane: -1, note: -1 });
      lists.push(group);
    }
    return lists.at(-1)!;
  }
  protected happens(lane: Lane, mark: Mark, n: number, other?: Lane) {
    if (other) {
      this.trees.set(other.id, []);
      this.codes.set(other.id, other.code ? `${other.code.span.at} ${other.code.span.end}` : '');
    }
    if (lane.isGuest) return;
    const list = this.listAt(lane, Math.max(0, lane.depth(mark)));
    if (mark === MARK.met || mark === MARK.end) return;
    list.push({ key: `${mark} ${mark === MARK.caught ? n : lane.at}`, to: mark === MARK.fork ? n : 0, group: null, lane: other?.id ?? -1, note: -1 });
  }
  note(frame: Frame) {
    const lane = frame.mark as Lane;
    if (lane.isGuest) this.guests.set(this.notes, this.last.get(lane.id)!);
    else {
      this.listAt(lane, lane.depth(MARK.note)).push({ key: `note ${lane.at}`, to: 0, group: null, lane: -1, note: this.notes });
      this.last.set(lane.id, this.notes);
    }
    this.notes += 1;
  }
  part() {
    this.parted = { notes: this.notes, lanes: this.lanes };
  }
  override settled(promise?: Obj, _value?: Value, isBroken?: boolean) {
    if (isBroken) this.broken.push(pledgeOf(promise)!);
  }
  /** Whether something was thrown that nobody asked for. Node.js would take offence at that. */
  isLeftOver = () => this.broken.some(({ isHeard }) => !isHeard);
}

/** Which note of one run is which of the other, by going through both trees from the top. */
function pairsOf(one: Scribe, other: Scribe): Map<number, number> {
  const pairs = new Map<number, number>();
  const lists: [Item[], Item[]][] = [[one.trees.get(0)!, other.trees.get(0)!]];
  const isCall = ({ lane }: Item) => lane >= 0;
  while (lists.length) {
    const [was, is] = lists.pop()!;
    for (let i = 0, j = 0; i < was.length && j < is.length; ) {
      const [a, b] = [was[i], is[j]];
      if (a.key !== b.key) {
        // A step may have called more often in one of them. After everything else there is nothing in common any more.
        if (isCall(b)) j++;
        else if (isCall(a)) i++;
        else {
          // Or both have thrown something in the same `try`.
          const isCaught = ({ key }: Item) => key.startsWith(`${MARK.caught} `);
          const door = is.slice(j).find(isCaught);
          const at = door ? was.findIndex(({ key }, k) => k >= i && key === door.key) : -1;
          if (at < 0) break;
          [i, j] = [at, is.indexOf(door!)];
        }
        continue;
      }
      i++;
      j++;
      if (a.note >= 0) pairs.set(b.note, a.note);
      if (a.group) lists.push([a.group, b.group!]);
      if (isCall(a) && one.codes.get(a.lane) === other.codes.get(b.lane)) lists.push([one.trees.get(a.lane)!, other.trees.get(b.lane)!]);
      if (a.to !== b.to) break;
    }
  }
  return pairs;
}

/** A change may keep a program from ever coming to an end. Then it is of no use here. */
const ifItEnds = (agrees: (each: Case) => void) => (each: Case | null) => {
  try {
    if (each) agrees(each);
  } catch (error) {
    if (!(error instanceof OutOfSteps)) throw error;
  }
};

function scribe(each: Case, isReal: boolean) {
  const { text, change, time } = each;
  let made!: Scribe;
  const lines = inMachine(text, STEPS, (machine) => {
    made = new Scribe(machine);
    machine.follower = made;
    machine.watcher = (frame) => made.note(frame);
    machine.changer = turnedAt(time, () => made.part(), isReal);
    return change;
  });
  return { lines, made };
}

test('something else in the place of a value does what it does if it is written there', () => {
  const agrees = ifItEnds((each) => {
    const { text, change, time } = each;
    const { lines: ours, made } = scribe(each, true);
    if (made.isLeftOver()) return;
    // Node.js puts numbers of its own into promises.
    const plain = (lines: string[]) => lines.map((line) => line.replace(/symbol: \d+(, )?/g, ''));
    const theirs = plain(inHost(inText(text, change, time)));
    // A function that is read as a text shows what was written into it.
    if (theirs.some((line) => line.includes('swap('))) return;
    assert.deepEqual(plain(ours), theirs, said(each));
  });
  forAll(casesOf(wholePrograms), agrees);
  forAll(casesOf(corners), agrees);
});

/**
 * Everything in a thing in words, with nothing left out but what a function knows. Whatever is there twice is known by its number. Null if there is so
 * much in it that it would take too long to go through it each time.
 */
function contentsOf(value: Value): string | null {
  if (!(value instanceof Obj)) return '';
  const met = new Map<Obj, number>([[value, 0]]);
  const words: string[] = [];
  const say = (part: unknown) => {
    if (part instanceof Obj && !met.has(part)) met.set(part, met.size);
    words.push(part instanceof Obj ? `#${met.get(part)}` : part instanceof Accessor ? [part.get, part.set].map((turn) => { say(turn); return ''; }).join() : `${typeof part} ${Object.is(part, -0) ? '-0' : String(part)}`);
  };
  for (const each of met.keys()) {
    if (words.length > 300) return null;
    words.push(`\n${each.kind}`);
    if (each instanceof Func) words.push(`${each.code.file.path} ${each.code.span.at}`);
    else if (isCallable(each)) say(each.own('name')?.value);
    if (each instanceof Func) for (const { value: held } of each.cells) say(held instanceof Obj || (typeof held === 'object' && held) ? 'a thing' : held);
    else if (isCallable(each)) say(each.inner);
    if (isCallable(each)) continue;
    if (isProxy(each)) {
      const { target, handler } = each.inner as { target: unknown; handler: unknown };
      [target, handler].forEach(say);
      continue;
    }
    words.push(String(each.isOpen));
    const maker = each.proto?.values[each.proto.shape.find('constructor')];
    if (maker instanceof Obj) words.push(maker instanceof Func ? `${maker.code.file.path} ${maker.code.span.at}` : String(maker.own('name')?.value));
    else say(each.proto);
    if (each instanceof List || each instanceof Row) {
      if (each.items.length > 100) return null;
      Array.from(each.items as ArrayLike<unknown>).forEach(say);
    }
    if (each.inner instanceof Map) [...each.inner].flat().forEach(say);
    else if (each.kind === 'Promise') [pledgeOf(each)!.state, pledgeOf(each)!.value].forEach(say);
    else if (each.kind === 'RegExp') words.push(JSON.stringify(each.inner, ['source', 'flags']));
    else if (typeof each.inner !== 'object') say(each.inner);
    each.shape.names.forEach((name, i) => [name, each.shape.flags[i], each.values[i]].forEach(say));
    each.secrets?.forEach((held) => say(held.value));
  }
  return words.join();
}

type Place = { at: number; end: number };
/** The run as it was and the changed one, side by side. Every value of the changed one with what it stands against, as the engine says. */
function beside({ text, change, time }: Case) {
  let track!: Track;
  const found: [Relation, number][] = [];
  const missed = new Set<number>();
  /** The number of the thing for every note of the run as it was. */
  const numbers: number[] = [];
  const values: Value[] = [];
  /** What was in each thing at that time. */
  const [insides, insidesNow]: (string | null)[][] = [[], []];
  const [parts, partsNow]: Place[][] = [[], []];
  const before = inMachine(text, STEPS, (machine) => {
    track = new Track(machine);
    machine.follower = track;
    machine.watcher = (frame, place, value) => {
      numbers.push(track.length);
      values.push(value);
      insides.push(contentsOf(value));
      parts.push(frame.code.file.spans[place]);
      track.note(frame, place, value);
    };
    machine.changer = turnedAt(time, () => track.start(), false);
    return change;
  });
  let other!: Beside;
  const valuesNow: Value[] = [];
  const after = inMachine(text, STEPS, (machine) => {
    other = new Beside(machine, track, true, {
      value: (relation, was) => void found.push([relation, was]),
      failed() {},
      caught() {},
      missing: (at) => {
        assert.ok(!missed.has(at), 'It is missed twice');
        missed.add(at);
      },
    });
    machine.follower = other;
    machine.watcher = (frame, place, value) => {
      valuesNow.push(value);
      insidesNow.push(contentsOf(value));
      partsNow.push(frame.code.file.spans[place]);
      other.note(frame, place, value);
    };
    machine.changer = turnedAt(time, (frame) => other.start(frame));
    return change;
  });
  other.finish();
  return { before, after, found, missed, numbers, values, valuesNow, insides, insidesNow, parts, partsNow };
}

test('two runs of a small program part and meet where a reader would say', () => {
  /** What the changed run tells, with + if only it does, and behind - what it has left out. */
  const told = (text: string, part: string, instead: string, time = 1) => {
    const at = TOOLS.length + text.indexOf(part);
    const place = placesIn(TOOLS + text).find((each) => each.at === at && each.end === at + part.length);
    assert.ok(place, part);
    const { found, missed, numbers, parts, partsNow } = beside({ text, change: { ...place, text: instead }, time });
    const letter = ({ at, end }: Place) => /^tell\('([a-z])'\)$/.exec((TOOLS + text).slice(at, end))?.[1];
    const from = partsNow.length - found.length;
    const now = partsNow.flatMap((part, i) => (letter(part) ? [(found[i - from]?.[0] === 'only' ? '+' : '') + letter(part)] : []));
    const left = parts.flatMap((part, i) => (letter(part) && missed.has(numbers[i]) ? [letter(part)] : []));
    return [...now, ...(left.length ? ['-', ...left] : [])].join(' ');
  };
  const rounds = "outer: for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { if (j === 1) continue outer; tell('a'); } tell('b');";
  assert.equal(told(rounds, 'j < 2', '!it'), 'a b - a');
  assert.equal(told(rounds, 'j < 2', '!it', 0), 'b - a a');
  // The next round of the outer loop is the next one in both, however the last was left.
  const left = "outer: for (let i = 0; i < 2; i++) { tell('a'); for (let j = 0; j < 2; j++) { if (j === 1) continue outer; if (i === 1) break outer; tell('b'); } tell('c'); } tell('d');";
  assert.equal(told(left, 'j < 2', 'false'), 'a +c a d - b');
  // A longer list goes on where the shorter one has ended.
  assert.equal(told("for (const x of [1, 2]) tell('a'); tell('b');", '[1, 2]', '[...it, 3]'), 'a a +a b');
  // It is thrown sooner and by something else, but caught in the same place.
  assert.equal(told("try { for (const x of [1]) { tell('a'); throw x; } } catch { tell('b'); } tell('c');", '[1]', '3'), 'b c - a');
  assert.equal(told("try { for (const x of 1 + 2) { tell('a'); throw x; } } catch { tell('b'); } tell('c');", '1 + 2', '[1]'), '+a b c');
  assert.equal(told("const q = 0; try { if (q > 0) throw 1; tell('a'); throw 2; } catch { tell('b'); } tell('c');", 'q > 0', 'true'), 'b c - a');
  // Here it is thrown in one of them only.
  assert.equal(told("try { tell('a'); [1].at(0); tell('b'); } catch { tell('c'); } tell('d');", '[1].at(0)', 'it.a.b'), 'a +c d - b');
  // What is always done is done either way.
  assert.equal(told("const f = (q) => { try { if (q > 0) return 1; tell('a'); } finally { tell('b'); } tell('c'); }; f(0); tell('d');", 'q > 0', 'true'), 'b d - a c');
  // Two decisions end in the same place, and one of them lies in the other.
  assert.equal(told("const q = 1; if (q > 1) tell('a'); else if (q > 0) tell('b'); tell('c');", 'q > 0', 'false'), 'c - b');
  assert.equal(told("const q = 1; if (q > 1) tell('a'); else if (q > 0) tell('b'); tell('c');", 'q > 1', 'true'), '+a c - b');
  // The change stands right before the place where two ways meet.
  assert.equal(told("let n = 0; for (const x of [1, 2]) { if (n || x > 2) tell('a'); tell('b'); }", 'x > 2', '(n = 1, false)', 0), 'b +a b');
  // What is put off belongs to where that was done.
  assert.equal(told("const q = 0; if (q > 0) Promise.resolve().then(() => tell('a')); Promise.resolve().then(() => tell('b')); tell('c');", 'q > 0', 'true'), 'c +a b');
});

test('what belongs together in two runs is the same step in the same place of both', () => {
  let [together, apart] = [0, 0];
  const agrees = ifItEnds((each) => {
    const [was, is] = [scribe(each, false), scribe(each, true)];
    const { before, after, found, missed, numbers, values, valuesNow, insides, insidesNow } = beside(each);
    const noteOf = new Map(numbers.map((number, i) => [number, i]));
    assert.deepEqual([before, after], [was.lines, is.lines]);
    const pairs = pairsOf(was.made, is.made);
    const from = is.made.parted.notes;
    // Until the change comes nothing is compared, as everything is the same.
    for (const [b, a] of pairs) if (b < from) assert.equal(a, b);
    const numberOf = new Map(numbers.map((number, i) => [i, number]));
    const taken = new Set<number>();
    // If the value is what it was, then so is everything.
    if (each.change.text === 'it') assert.ok(!missed.size && found.every(([relation]) => relation === 'same'), said(each));
    found.forEach(([relation, at], i) => {
      const partner = pairs.get(is.made.guests.get(from + i) ?? from + i);
      if (partner !== undefined) taken.add(numberOf.get(partner)!);
      agree(relation === 'only' ? undefined : at, partner === undefined ? undefined : numberOf.get(partner), () => `${i}: ${said(each)}`);
      const before = noteOf.get(at) ?? 0;
      const [was, now] = [values[before], valuesNow[from + i]];
      if (relation === 'only' || !noteOf.has(at) || typeof now === 'symbol') return;
      if (insides[before] === null || insidesNow[from + i] === null) return;
      const isSame = was instanceof Obj && now instanceof Obj ? insides[before] === insidesNow[from + i] : Object.is(was, now);
      agree(relation === 'same', isSame, () => `${i}: ${said(each)}`);
    });
    // And whatever was done before and has no partner is missed.
    for (let i = was.made.parted.notes; i < numbers.length; i++) agree(missed.has(numbers[i]), !taken.has(numbers[i]), () => `${i} is ${missed.has(numbers[i]) ? '' : 'not '}missed: ${said(each)}`);
    together += taken.size;
    apart += missed.size;
  });
  forAll(casesOf(wholePrograms), agrees);
  forAll(casesOf(corners), agrees);
  assert.ok(together > 1000 && apart > 100);
});
