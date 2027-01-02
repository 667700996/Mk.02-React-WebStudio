/**
 * What the page says about a changed run: what becomes of the test, which lines are not as they were, which changes nobody notices, and what
 * kept a line from running. Small programs show that it is what a reader would say. Then random programs are changed in their text as well, and
 * what comes of that has to be what was said of them.
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { parse } from '../../src/mirror/language/parse.ts';
import { eachChild, type Node } from '../../src/mirror/language/syntax.ts';
import { linesOf, type Spot } from '../../src/mirror/trial/lines.ts';
import { runTrial } from '../../src/mirror/trial/trial.ts';
import { doubtsOf } from '../../src/mirror/whatif/doubt.ts';
import { createUnrun, type Obstacle } from '../../src/mirror/whatif/unrun.ts';
import { createWhatIf, type Instead } from '../../src/mirror/whatif/whatif.ts';
import { forAll, gen } from '../support/property.ts';
import { OWN, pieceWith } from '../support/trials.ts';
import { forking } from './forking.ts';

const STEPS = 1e6;
/** The random programs are done long before that, unless they never are. */
const FEW = 50_000;
const SUM = `export function sum(list: number[], most = 9) {
  let total = 0;
  for (const each of list) {
    if (each > 2) total += each;
    else total -= 1;
  }
  const words = total > most ? 'much' : 'little';
  const kind = typeof words;
  return [total, words];
}`;
const open = (code: string, call: string) => {
  const own = pieceWith(code, call);
  const { record } = runTrial(own, OWN, STEPS);
  const whatIf = createWhatIf(own, OWN, STEPS);
  /** The moment at which this part came to something for the nth time. */
  const momentOf = (part: string, time = 1) => {
    for (let moment = 0, times = 0; moment <= record!.range.to; moment++) {
      if (record!.view(moment)!.here.code === part && ++times === time) return moment;
    }
    throw new Error(`${part} was not there ${time} times`);
  };
  const ask = (part: string, text: string, { time = 1, isAlways = false } = {}) => whatIf.ask({ moment: momentOf(part, time), text, isAlways });
  return { own, record: record!, whatIf, ask };
};

/** Says in short why a line did not run. */
const openUnrun = (code: string, call: string, steps = STEPS) => {
  const own = pieceWith(code, call);
  const why = createUnrun(own, OWN, steps);
  const brief = ({ kind, spot, text }: Obstacle) => `${kind}: ${kind === 'uncalled' || kind === 'idle' ? text : spot.code} in line ${spot.line}${kind === 'turned' || kind === 'empty' ? ` is ${text}` : kind === 'thrown' ? `, ${text}` : ''}`;
  const said = (line: number): string => {
    const { obstacle, wish, isReached, next, isOver } = why(line)!;
    if (!obstacle) return 'nobody can say';
    if (wish) assert.equal(wish.isAlways, !isReached, 'Once is enough if anything is');
    return `${brief(obstacle)}${wish ? `, ${wish.text} ${isReached ? 'helps' : `does not, then ${next ? brief(next) : 'nobody can say'}`}` : ''}${isOver ? '' : ', so far'}`;
  };
  return { missed: runTrial(own, OWN, steps).record!.missed(), said };
};

test('whatever follows from another value is told, and nothing else', () => {
  const { ask, whatIf } = open(SUM, "const [total] = own.sum([1, 5, 2]); if (total !== 3) throw new Error('It is ' + total);");
  const told = (part: string, text: string, how = {}) => {
    const { moment, outcome, lines, begun, rarer, gone, isWhole } = ask(part, text, how) as Instead;
    assert.ok(isWhole);
    const { here, lines: seen } = whatIf.view(moment)!;
    return { was: seen.find((each) => each.moment === moment)!.was, now: here.text, words: outcome.words, lines, begun, rarer, gone };
  };
  // The same value is no change at all.
  assert.deepEqual(told('each > 2', 'it', { time: 2 }), { was: null, now: 'true', words: '', lines: [], begun: [], rarer: [], gone: [] });
  // The 5 is not added but 1 is taken away, and then it is 3 less in the end.
  assert.deepEqual(told('each > 2', '!it', { time: 2 }), { was: 'true', now: 'false', words: 'Error: It is -3', lines: [4, 5, 7, 9], begun: [], rarer: [], gone: [] });
  const seen: string[] = [];
  for (let at = whatIf.nextDifference(-1, 1); at !== null; at = whatIf.nextDifference(at, 1)) {
    const { here, difference, lines } = whatIf.view(at)!;
    const { was, isNew } = lines.find(({ moment }) => moment === at)!;
    seen.push(`${difference}: ${here.code} → ${here.text}${isNew ? ', only now' : `, not ${was}`}`);
  }
  assert.deepEqual(seen, ['1: each > 2 → false, not true', '2: total -= 1 → -2, only now', '3: total -= 1 → -3, not 3', '4: total → -3, not 3', '5: [total, words] → [-3, "little"], not [3, "little"]']);

  const back: number[] = [];
  for (let at = whatIf.nextDifference(Infinity, -1); at !== null; at = whatIf.nextDifference(at, -1)) back.push(whatIf.view(at)!.difference);
  assert.deepEqual(back, [5, 4, 3, 2, 1]);

  // The line of the test that had the sum is not as it was either.
  const { files } = ask('each > 2', '!it', { time: 2 }) as Instead;
  assert.deepEqual(files, [['own.test.ts', null, 1]]);

  // A variable gets the other value, every name of the place is known, and `it` is only what it was.
  assert.equal(told('total += each', 'list.length + most + it', { time: 1 }).words, 'Error: It is 15');
  assert.deepEqual(told('each > 2', 'true', { isAlways: true }).gone, [5]);
  // The loop ends one turn earlier, and the lines in it come to what they came to.
  assert.deepEqual(told('list', 'it.slice(0, 2)').rarer, [4, 5]);
  // What does not come to anything is thrown where the value was.
  const thrown = told('total > most', 'it.a.b');
  assert.deepEqual([thrown.words.slice(0, 10), thrown.gone], ['TypeError:', [8, 9]]);

  // What `n++` tells is what there was before, so that is what becomes another.
  const counting = open('export function up(n: number) {\n  const was = n++;\n  return [was, n];\n}', "if (own.up(1).join() !== '1,2') throw new Error('other');");
  const up = counting.ask('n++', "it === 1 ? '5' : 0") as Instead;
  assert.deepEqual([counting.whatIf.view(up.moment)!.here.text, counting.whatIf.record!.textAt(counting.whatIf.record!.range.to)], ['5', '[5, 6]']);

  // The same list with something else in it is not what it was, even where nobody sees it.
  const long = open("export function two() {\n  const list = Array.from({ length: 200 }, (_, i) => i);\n  const copy = list.slice();\n  return copy;\n}", 'own.two();');
  const inside = long.ask('Array.from({ length: 200 }, (_, i) => i)', '(it[100] = -1, it)') as Instead;
  assert.deepEqual([inside.lines, inside.isHasty], [[2, 3, 4], false]);
  assert.ok(long.whatIf.view(inside.moment)!.lines.some(({ line, isInside, was }) => line === 2 && isInside && was === null));

  // Another list with the same in it is as good as this one.
  assert.deepEqual((long.ask('list.slice()', 'it.map((each) => each)') as Instead).lines, []);

  // What is different in the middle of a line can be walked to, even if the line comes to the same in the end.
  const middle = open('export function size(list: number[]) {\n  return Math.min(list.length, 1);\n}', 'own.size([1, 2]);');
  const { lines: changed } = middle.ask('list.length', '5') as Instead;
  const at = middle.whatIf.nextDifference(-1, 1)!;
  assert.deepEqual([changed, middle.whatIf.view(at)!.here.text, middle.whatIf.nextDifference(at, 1)], [[2], '5', null]);

  // What was put there may throw. Then that is seen where the value would have been, and can be walked to.
  const caught = open('export function first(list: number[]) {\n  let n = 1;\n  try {\n    n = list.length;\n  } catch {\n    n = 5;\n  }\n  Object(n);\n  return n;\n}', 'own.first([1, 2]);');
  const thrower = caught.ask('list.length', 'it.a.b') as Instead;
  const { here, lines: shown, difference } = caught.whatIf.view(thrower.moment)!;
  assert.deepEqual([here.code, here.text, difference], ['list.length', "threw TypeError: Cannot read properties of undefined (reading 'b')", 1]);
  assert.equal(shown.find(({ line }) => line === here.line)!.was, '2');
  assert.deepEqual([thrower.lines, thrower.begun, thrower.gone], [[4, 6, 8, 9], [6], []]);
  // Whoever is called for it may catch something, and then there is a value all the same.
  const helped = caught.ask('list.length', '(() => { try { return it.a.b; } catch { return 7; } })()') as Instead;
  assert.equal(caught.whatIf.view(helped.moment)!.here.text, '7');
  // Of a statement nothing is said, unless it came to something before.
  const nothing = caught.ask('Object(n)', 'undefined') as Instead;
  const bare = caught.whatIf.view(nothing.moment)!;
  assert.deepEqual([bare.here.text, bare.lines.find(({ line }) => line === 8)!.text], ['undefined', 'undefined']);
  const plain = open('export function told(list: number[]) {\n  list.forEach(() => {});\n  return list.length;\n}', 'own.told([1]);');
  plain.ask('list.length', 'it + 1');
  assert.equal(plain.whatIf.view(plain.record.seek(-1, 1, 2)!)!.here.text, '');
  // Of a run that never ends nobody can say what it leaves out.
  const endless = caught.ask('list.length', '(() => { for (;;); })()') as Instead;
  assert.deepEqual([endless.isWhole, endless.hadEnd, endless.gone], [false, true, []]);

  const refused = (text: string) => ask('each > 2', text);
  assert.deepEqual(refused('it +'), { words: 'Something is missing at the end', at: 4 });
  assert.deepEqual(refused('it) + (1'), { words: 'A bracket is closed here that was never opened', at: 2 });
  for (const [text, at] of [['it; 1', 2], ['it 1', 3], ['it, 2; 3', 5]] as const) assert.deepEqual(refused(text), { words: 'This is more than one expression', at });
  assert.deepEqual(refused('it + ]'), { words: 'Expected a value, found ]', at: 5 });
  for (const text of ['', 'it; 1', 'await it', 'it)', 'it) + (1', 'super.x', '() => super.x', 'it.#n', Array(5000).fill('it').join(' + ')]) assert.ok('words' in refused(text), text);
  // A name that nobody knows is no mistake of the text.
  assert.equal(told('each > 2', 'nobody').words, 'ReferenceError: nobody is not defined');
});

test('a changed run that is very long is judged to its end, and what nobody takes is not held against a test', () => {
  const long = pieceWith('export function count(n: number) {\n  let at = 0;\n  while (at < n) at += 1;\n  return at;\n}', "if (own.count(150000) !== 150000) throw new Error('other');");
  const end = createWhatIf(long, OWN, 1e7).ask({ moment: 1, text: '7', isAlways: false }) as Instead;
  assert.deepEqual([end.outcome.state, end.hadEnd, end.lines.length > 0], ['passed', true, true]);
  const other = createWhatIf(long, OWN, 1e7).ask({ moment: 1, text: '0.5', isAlways: false }) as Instead;
  assert.deepEqual([other.outcome.state, other.outcome.words], ['failed', 'Error: other']);

  // A number that takes long to write down is only said to be large, and one that takes long to make costs more steps.
  const vast = createWhatIf(long, OWN, 1e7);
  const power = vast.ask({ moment: 1, text: '(-2n) ** 1000001n', isAlways: false }) as Instead;
  assert.equal(vast.view(power.moment)!.here.text, '≈-1.98e+301030n');
  const endless = createWhatIf(long, OWN, 1e6).ask({ moment: 1, text: '(() => { for (let n = 3n ** 90000n;; n *= n) if (!n) return n; })()', isAlways: false }) as Instead;
  assert.notEqual(endless.outcome.state, 'passed');

  const idle = pieceWith(`export function run(list: number[]) {
  const seen: number[] = [];
  list.forEach((each) => seen.push(each));
  void seen.indexOf(1);
  if (list[0] > 0 || seen.at(0)) seen.at(1);
  for (let i = 0; i < 2; i++, seen.at(i));
  const more = list.map((each) => each + 1);
  seen.indexOf(1), seen.indexOf(2);
  return more.length;
}`, "if (own.run([1, 2]) !== 2) throw new Error('other');");
  const { each } = doubtsOf(idle, OWN, STEPS);
  const told = [...each()].map(({ spot, state, isTaken }) => `${spot.line}: ${spot.code}${state === 'failed' ? ' is seen' : isTaken ? '' : ' is not taken'}`);
  assert.deepEqual(told, ['3: seen.push(each) is not taken', '5: list[0] > 0 || seen.at(0)', '6: i < 2', '7: each + 1', '9: more.length is seen']);

  // Here only the test takes it, and hardly looks at it.
  const [double] = doubtsOf(pieceWith('export const double = (n: number) => n * 2;', "if (!(own.double(2) > 0)) throw new Error('other');"), OWN, STEPS).each();
  assert.deepEqual([double.state, double.isTaken], ['passed', true]);

  // One that only takes longer is not said to fail.
  const slow = doubtsOf(pieceWith('export const rounds = 2;', 'for (let i = 0; i < (own.rounds === 2 ? 1 : 1e6); i++);'), OWN, 1e7);
  assert.deepEqual([...slow.each()].map(({ state }) => state), ['going']);

  // If the run was only seen up to some moment, then what comes later is not new.
  const halves = pieceWith('export function halves(n: number) {\n  let at = 0;\n  while (at < n) at += 1;\n  at += 5;\n  return at;\n}', 'own.halves(100);');
  const half = createWhatIf(halves, OWN, STEPS, 50).ask({ moment: 20, text: 'it', isAlways: false }) as Instead;
  assert.deepEqual([half.begun, half.lines, half.isWhole, half.outcome.state], [[], [], false, 'passed']);

  // A test that is never over says so, and does not claim that it is not there.
  assert.equal(runTrial(pieceWith('export const never = new Promise(() => {});', 'return own.never;'), OWN, STEPS).outcome.words, 'It waits for something that never comes');
});

test('a line that did not run names what kept it from that', () => {
  const code = `export function sort(list: number[], kind?: string) {
  const deep = (n: number) => {
    return n + 1;
  };
  if (list.length > 5) {
    if (list[0] > 100) {
      return list[0];
    }
    return list[1];
  }
  for (const each of [] as number[]) {
    list.push(each);
  }
  try {
    list.at(0);
  } catch {
    list.pop();
  }
  switch (kind) {
    case 'a':
      return list[2];
  }
  const name = kind ??
    String(deep);
  if (list[1] === 2) return name;
  return list.join();
}
export const other = (list: number[]) => {
  return list.length;
};`;
  const { missed, said } = openUnrun(code, "own.sort([1, 2], 'c');");
  assert.deepEqual(missed, [3, 6, 7, 9, 12, 17, 21, 24, 26, 29]);
  assert.deepEqual(missed.map(said), [
    'uncalled: deep in line 2',
    'turned: list.length > 5 in line 5 is false, !it helps',
    'turned: list.length > 5 in line 5 is false, !it does not, then turned: list[0] > 100 in line 6 is false',
    'turned: list.length > 5 in line 5 is false, !it helps',
    'empty: [] in line 11 is []',
    'calm: try { in line 14',
    "turned: kind in line 19 is \"c\", 'a' helps",
    'turned: kind in line 23 is "c", undefined helps',
    'turned: list[1] === 2 in line 25 is true, !it helps',
    'uncalled: other in line 28',
  ]);
});

test('a line that was on its way and left is not put down to a decision that led there', () => {
  const code = `const check = (n: number) => {
  if (n > 1) throw new Error('no');
};
export function thrown(list: number[]) {
  for (const each of list) {
    check(each);
    if (each > 5) continue;
    list.push(each);
  }
  return list;
}
export function caught(list: number[]) {
  try {
    thrown(list);
    list.pop();
  } catch (error) {
    list.push(1);
    try {
      throw error;
    } finally {
      list.push(2);
    }
  }
  return list.length;
}
export function* some(n: number) {
  if (n > 0) {
    yield n;
    n += 1;
  }
}
export const waiting = async (n: number) => {
  await new Promise(() => {});
  n += 1;
};
export const endless = (n: number) => {
  while (n > 0) {
    n += 1;
  }
  return -n;
};`;
  const reasons = (call: string, steps?: number) => {
    const { missed, said } = openUnrun(code, call, steps);
    return Object.fromEntries(missed.map((line) => [line, said(line)] as const).filter(([, words]) => !words.startsWith('uncalled')));
  };
  const thrown = 'thrown: check(each) in line 6, Error: no';
  assert.deepEqual(reasons('try { own.thrown([2]); } catch {}'), { 7: thrown, 8: thrown, 10: thrown });
  // In the second round it comes no further, and what was caught and thrown on is still due to where it came from.
  assert.deepEqual(reasons('try { own.caught([1, 2]); } catch {}'), { 10: thrown, 15: 'thrown: thrown(list) in line 14, Error: no', 24: 'thrown: thrown(list) in line 14, Error: no' });
  assert.match(reasons('own.some(1);')[27], /^idle: some/);
  assert.match(reasons('own.some(1).next();')[29], /^unasked: yield n in line 28/);
  assert.match(reasons('for (const each of own.some(1)) break;')[29], /^unasked: yield n in line 28/);
  assert.match(reasons('own.some(0).next();')[28], /^turned: n > 0 in line 27 is false, !it helps/);
  assert.match(reasons('own.waiting(1);')[34], /^waits: await new Promise/);
  assert.match(reasons('own.endless(1);', 20_000)[40], /^stopped: n > 0 in line 37, so far/);
  // Whoever gets out of a `try` or a loop early does not come to what is behind it.
  const early = openUnrun(`export function early(rows: number[][], n: number) {
  try {
    rows.at(Number('1.5') / Symbol.length).concat(null!.length);
  } catch {
    if (n > 5) return 1;
  }
  try {
    if (n > 1) return 2;
  } finally {
    n += 1;
  }
  n += 2;
  return n;
}
export function inside(rows: number[][]) {
  let n = 0;
  outer: for (const row of rows) {
    for (const each of row) {
      if (each > 1) continue outer;
      n += each;
    }
    n += 100;
  }
  return n;
}
export function caught(text: string) {
  try {
    JSON.parse(text);
  } catch {
    return 1;
  }
  let n = 2;
  while (n > 0) {
    if (text) return n;
    n -= 1;
  }
  return 5;
}`, 'own.early([], 3), own.inside([[1, 2], [3]]), own.caught("{");');
  assert.equal(early.said(12), 'turned: n > 1 in line 8 is true, !it helps');
  assert.equal(early.said(22), 'turned: each > 1 in line 19 is true, !it helps');
  assert.match(early.said(32), /^thrown: JSON.parse\(text\) in line 28, SyntaxError/);
  // Whoever waited once and was woken does not wait any more.
  const woken = openUnrun('export async function woken(text: string) {\n  await null;\n  JSON.parse(text);\n  return text + 1;\n}', 'return own.woken("{").catch(() => {});');
  assert.match(woken.said(4), /^thrown: JSON.parse\(text\) in line 3/);
  // A second loop hangs on nothing but the first.
  const loops = openUnrun('export function two(n: number) {\n  while (n > 0) n += 1;\n  while (n < 9) {\n    n += 2;\n  }\n  return n;\n}', 'own.two(1);', 20_000);
  assert.match(loops.said(4), /^stopped: n (> 0|\+= 1) in line 2, so far/);
  // Nothing that the page has not seen has happened.
  const { own, record } = open(code, 'own.caught([1, 1, 1]);');
  const line = record.view(3)!.here.line;
  assert.equal(createUnrun(own, OWN, STEPS, 3)(line)!.isOver, false);
});

/** These can be changed in the text by writing something around them. */
const WHOLE = new Set(['BinaryExpression', 'LogicalExpression', 'ConditionalExpression', 'CallExpression', 'ArrowFunctionExpression']);
/** A program that gives back what it came to, with as many lines as it can have. */
const linedUp = (text: string) => `export function run() {
const out = [];
const log = (value) => out.push(value);
${text.replace(/([{;]) /g, '$1\n')}
return out.join();
}`;
function wholeSpots(text: string) {
  const { spotOf } = linesOf(text);
  const found = new Map<string, Node>();
  const visit = (node: Node) => {
    if (WHOLE.has(node.type)) found.set(JSON.stringify(spotOf(node)), node);
    eachChild(node, visit);
  };
  visit(parse(text).program);
  return (spot: Spot) => found.get(JSON.stringify(spot));
}
/** The same program with the change in its text. */
const inText = (text: string, { at, end }: Node, instead: string, isAlways: boolean) =>
  `${text.slice(0, at)}swap(${text.slice(at, end)}, (it) => ${instead})${text.slice(end)}
let times = 0;
const swap = (was, make) => (times++ === 0 || ${isAlways} ? make(was) : was);`;
/** The `if` around a line that asks for this. */
function gateOf(text: string, asked: Node, line: number): Node | null {
  const at = linesOf(text).startOf(line)!;
  let gate: Node | null = null;
  const visit = (node: Node) => {
    if (node.type === 'IfStatement' && node.test.at === asked.at && node.test.end === asked.end && at > asked.end && at < node.end) gate = node;
    eachChild(node, visit);
  };
  visit(parse(text).program);
  return gate;
}
/** Every other decision of the program is made by chance, and this one always as it was. */
function shaken(text: string, kept: Node, was: string, number: number) {
  const chosen: { node: Node; words: string }[] = [{ node: kept, words: was }];
  const visit = (node: Node) => {
    const test = (node.type === 'IfStatement' || node.type === 'ConditionalExpression') && node.test;
    if (test && chosen.every(({ node: { at, end } }) => test.end <= at || test.at >= end)) chosen.push({ node: test, words: 'chance()' });
    eachChild(node, visit);
  };
  visit(parse(text).program);
  const written = chosen.sort((a, b) => b.node.at - a.node.at).reduce((now, { node: { at, end }, words }) => now.slice(0, at) + words + now.slice(end), text);
  return `${written}\nlet chances = ${number};\nconst chance = () => (chances = (chances * 1103515245 + 12345) % 2147483648) % 7 < 4;`;
}
/** Some of the changed ones never end, and then there is no need to wait for long. */
function comesTo(text: string, patience = 5000): string {
  try {
    return vm.runInNewContext(`${text.replace('export ', '')}\nrun();`, {}, { timeout: patience });
  } catch (error) {
    return String(error);
  }
}

test('a change that nobody notices leaves everything as it was, and a decision turned round leads to the line', () => {
  let [noticed, unnoticed, reached, missed, kept] = [0, 0, 0, 0, 0];
  // Some of what there is to be tried in a program is enough, as there are many programs.
  forAll((random) => ({ program: forking(random), one: gen.int(0, 99)(random) }), ({ program, one }) => {
    const text = linedUp(program);
    const nodeAt = wholeSpots(text);
    const expected = comesTo(text);
    const own = pieceWith(text, `if (own.run() !== '${expected}') throw new Error('other');`);

    const part = { index: one % 8, of: 8 };
    const doubts = doubtsOf(own, OWN, FEW, part);
    const record = runTrial(own, OWN, FEW).record!;
    let count = 0;
    for (const { spot, text: instead, moment, state, isTaken } of doubts.each()) {
      const isSeen = state !== 'passed';
      count += 1;
      assert.equal(record.view(moment)!.here.code, spot.code);
      // A short function in these programs gives something that is always taken.
      assert.ok(isTaken);
      const node = nodeAt(spot);
      if (!node) continue;
      assert.equal(isSeen, comesTo(inText(text, node, instead, true), isSeen ? 10 : undefined) !== expected, `${instead} for ${spot.code} in line ${spot.line}\n${text}`);
      if (isSeen) noticed += 1;
      else unnoticed += 1;
    }
    assert.equal(count, Math.ceil((doubts.count - part.index) / part.of));

    const why = createUnrun(own, OWN, FEW);
    const lines = record.missed();
    for (const line of lines.length ? [lines[one % lines.length]] : []) {
      const found = why(line);
      assert.ok(found, `Nothing is said of line ${line}\n${text}`);
      const { obstacle, wish, isReached } = found;
      const node = obstacle?.kind === 'turned' ? nodeAt(obstacle.spot) : undefined;
      if (wish) assert.equal(record.view(wish.moment)!.here.code, obstacle!.spot.code);
      if (!obstacle || !wish || !node) continue;
      const changed = pieceWith(inText(text, node, wish.text, wish.isAlways), 'own.run();');
      assert.equal(isReached, !runTrial(changed, OWN, STEPS).record!.missed().includes(line), `${obstacle.spot.code} for line ${line}\n${text}`);
      if (isReached) reached += 1;
      else missed += 1;
      // There may be other ways to a line, but not if it lies inside of the decision.
      if (!/^(true|false)$/.test(obstacle.text) || !gateOf(text, node, line)) continue;
      for (const number of [1, 2, 3]) {
        const other = shaken(text, node, obstacle.text, number);
        assert.ok(runTrial(pieceWith(other, 'own.run();'), OWN, FEW).record!.missed().includes(line), `${obstacle.spot.code} is no reason for line ${line}\n${other}`);
        kept += 1;
      }
    }
  }, { runs: 120 });
  assert.ok(noticed > 50 && unnoticed > 50 && reached > 20 && missed > 0 && kept > 50, `${[noticed, unnoticed, reached, missed, kept]}`);
});
